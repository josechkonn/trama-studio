#!/usr/bin/env python3
"""
Mejora profesional de voz grabada (estilo micrófono de estudio) usando librerías open-source:
  - EQ adaptativo: mide el timbre de la voz por tercios de octava y lo acerca al de una voz de estudio
    (graves, caja, presencia y aire), sin subir bandas donde solo hay ruido
  - Nivelador y expansor suaves propios (sin puerta de ruido: no corta finales de palabra)
  - Spotify Pedalboard (Highpass, Compressor, Limiter)
  - Noisereduce (reducción espectral adaptativa de ruido de cuarto/ambiente)
  - Pyloudnorm (medición y normalización EBU R128 hacia -16 LUFS / <= -1.5 dBTP)

Uso:
  python3 mejorar_voz.py <entrada.wav> <salida.wav> [--modo estudio|suave|agresivo] [--lufs -16] [--pico -1.5] [--skip-denoise]
"""
import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
import pedalboard as pb
import pyloudnorm as pyln
import soundfile as sf
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.signal import fftconvolve, firwin2, resample_poly, welch

TARGET_SR = 48000

MODOS = {
    "suave": {"prop_decrease": 0.55, "eq": 0.5, "nivelar_db": 2.5, "expansor_db": 8.0, "comp_thresh_db": -20.0, "comp_ratio": 2.0},
    "estudio": {"prop_decrease": 0.78, "eq": 0.75, "nivelar_db": 4.0, "expansor_db": 14.0, "comp_thresh_db": -20.0, "comp_ratio": 2.8},
    "agresivo": {"prop_decrease": 0.92, "eq": 0.9, "nivelar_db": 6.0, "expansor_db": 22.0, "comp_thresh_db": -22.0, "comp_ratio": 3.5},
}

# Long-term average speech spectrum (Byrne et al. 1994, combined, dB per third of octave) and, on top of it, the
# colour of a close studio microphone: a bit more body, less boxiness, more presence and air.
TERCIOS = np.array([80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000], dtype=float)
HABLA = np.array([43.5, 54.4, 57.7, 56.8, 60.2, 60.3, 59.0, 62.1, 62.1, 60.5, 56.8, 53.7, 53.0, 52.0, 48.7, 48.1, 46.8, 45.6, 44.5, 44.3, 43.7, 43.4, 41.3, 40.7])
ESTUDIO = np.array([0, 1.0, 1.5, 1.5, 0.5, -1.0, -2.5, -3.5, -3.5, -2.0, -0.5, 0.5, 1.0, 2.0, 3.5, 4.5, 5.0, 4.5, 3.5, 2.0, 1.5, 1.5, 1.5, 1.0])
SUBIDA_MAX_DB = 6.0
BAJADA_MAX_DB = 6.0


def to_mono_48k(audio: np.ndarray, sr: int) -> np.ndarray:
    """Convierte a mono float32 a 48 kHz eligiendo el canal activo si un lado viene casi mudo."""
    arr = np.asarray(audio, dtype=np.float32)
    if arr.ndim == 2:
        if arr.shape[1] == 1:
            mono = arr[:, 0]
        else:
            rms_ch = [float(np.sqrt(np.mean(arr[:, c] ** 2))) for c in range(arr.shape[1])]
            max_rms = max(rms_ch) if rms_ch else 0.0
            activos = [arr[:, c] for c, r in enumerate(rms_ch) if r >= max_rms * 0.15 and r > 1e-6]
            mono = np.mean(activos, axis=0) if activos else np.mean(arr, axis=1)
    else:
        mono = arr

    mono = np.nan_to_num(mono, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)
    if sr != TARGET_SR and len(mono) > 0:
        g = math.gcd(int(sr), TARGET_SR)
        up = TARGET_SR // g
        down = int(sr) // g
        mono = resample_poly(mono, up, down).astype(np.float32)
    return mono


def medir_metricas(mono: np.ndarray, sr: int) -> dict:
    """Calcula piso de ruido (percentil 12 de ventanas de 50 ms), pico en dBFS y LUFS integrados."""
    if len(mono) == 0:
        return {"lufs": -70.0, "picoDb": -70.0, "pisoRuidoDb": -90.0}

    win = max(1, int(sr * 0.05))
    hop = max(1, int(sr * 0.025))
    frames_rms = []
    for start in range(0, max(1, len(mono) - win + 1), hop):
        seg = mono[start : start + win]
        r = float(np.sqrt(np.mean(seg * seg)))
        frames_rms.append(20.0 * math.log10(max(r, 1e-9)))
    if not frames_rms:
        r = float(np.sqrt(np.mean(mono * mono)))
        frames_rms = [20.0 * math.log10(max(r, 1e-9))]

    piso = float(np.percentile(frames_rms, 12))
    pico = float(np.max(np.abs(mono)))
    pico_db = 20.0 * math.log10(max(pico, 1e-9))

    lufs = -70.0
    if len(mono) >= int(sr * 0.45):
        try:
            meter = pyln.Meter(sr)
            stereo = np.column_stack([mono, mono])
            val = float(meter.integrated_loudness(stereo))
            if math.isfinite(val):
                lufs = val
        except Exception:
            pass
    if lufs <= -69.5:
        rms_total = float(np.sqrt(np.mean(mono * mono)))
        lufs = 20.0 * math.log10(max(rms_total, 1e-9))

    return {
        "lufs": round(lufs, 2),
        "picoDb": round(pico_db, 2),
        "pisoRuidoDb": round(piso, 2),
    }


def extraer_muestra_ruido(mono: np.ndarray, sr: int) -> np.ndarray | None:
    """Extrae los tramos más silenciosos (sin llegar a cero absoluto) para perfilar el ruido real del cuarto."""
    win = int(sr * 0.05)
    if len(mono) < win * 8:
        return None
    n_blocks = len(mono) // win
    blocks = mono[: n_blocks * win].reshape(n_blocks, win)
    rms = np.sqrt(np.mean(blocks * blocks, axis=1))
    validos = np.where(rms > 1e-6)[0]
    if len(validos) < 4:
        return None
    umbral = np.percentile(rms[validos], 18)
    ruido_idx = validos[rms[validos] <= umbral]
    if len(ruido_idx) < 3:
        return None
    muestra = blocks[ruido_idx].reshape(-1)
    return muestra if len(muestra) >= 2048 else None


def reducir_ruido_espectral(mono: np.ndarray, sr: int, prop_decrease: float) -> np.ndarray:
    """Elimina ruido de ambiente/ventilador/hum con noisereduce preservando armónicos vocales."""
    import noisereduce as nr

    if len(mono) < 4096:
        return mono
    muestra_ruido = extraer_muestra_ruido(mono, sr)
    kwargs = {
        "y": mono,
        "sr": sr,
        "stationary": False,
        "prop_decrease": prop_decrease,
        "n_fft": 2048,
        "time_constant_s": 1.2,
    }
    if muestra_ruido is not None:
        kwargs["y_noise"] = muestra_ruido
    limpio = nr.reduce_noise(**kwargs)
    return np.nan_to_num(limpio, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


def niveles(mono: np.ndarray, sr: int, ventana: float, salto: float) -> np.ndarray:
    """RMS level in dB of centred windows, one value every `salto` seconds."""
    n, h = max(1, int(sr * ventana)), max(1, int(sr * salto))
    acum = np.concatenate([[0.0], np.cumsum(mono.astype(np.float64) ** 2)])
    centros = np.arange(0, len(mono), h)
    ini, fin = np.clip(centros - n // 2, 0, len(mono)), np.clip(centros + n // 2 + 1, 0, len(mono))
    return 10.0 * np.log10(np.maximum((acum[fin] - acum[ini]) / np.maximum(1, fin - ini), 1e-12))


def aplicar_ganancia(mono: np.ndarray, sr: int, ganancia_db: np.ndarray, salto: float) -> np.ndarray:
    centros = np.arange(len(ganancia_db)) * max(1, int(sr * salto))
    curva = np.interp(np.arange(len(mono)), centros, ganancia_db)
    return (mono * 10.0 ** (curva / 20.0)).astype(np.float32)


def espectro_tercios(muestras: np.ndarray, sr: int) -> np.ndarray:
    f, p = welch(muestras, sr, nperseg=min(8192, len(muestras)))
    r = 2 ** (1 / 6)
    return np.array([10.0 * np.log10(p[(f >= c / r) & (f < c * r)].sum() + 1e-14) for c in TERCIOS])


def curva_eq(mono: np.ndarray, sr: int, fuerza: float) -> np.ndarray:
    """Gain per third of octave that brings this voice towards a studio one."""
    win = int(sr * 0.05)
    n = len(mono) // win
    if n < 20:
        return np.zeros(len(TERCIOS))
    bloques = mono[: n * win].reshape(n, win)
    db = 10.0 * np.log10(np.mean(bloques.astype(np.float64) ** 2, axis=1) + 1e-12)
    voz = db > np.percentile(db, 95) - 25.0
    ruido = db <= np.percentile(db, 10)
    if voz.sum() < 20:
        return np.zeros(len(TERCIOS))
    espectro = espectro_tercios(bloques[voz].ravel(), sr)
    fondo = espectro_tercios(bloques[ruido].ravel(), sr) if ruido.sum() >= 3 else np.full(len(TERCIOS), -140.0)
    medio = (TERCIOS >= 200) & (TERCIOS <= 4000)
    objetivo = HABLA + ESTUDIO
    # Level by the loudness of the middle, so only the tone is compared.
    dif = (objetivo - objetivo[medio].mean()) - (espectro - espectro[medio].mean())
    ganancia = gaussian_filter1d(dif, 0.8, mode="nearest") * fuerza
    ganancia = np.clip(ganancia, -BAJADA_MAX_DB, SUBIDA_MAX_DB)
    # Nothing to raise where there is no voice (codec cut-off, low rumble) or where it barely clears the room noise.
    ganancia = np.minimum(ganancia, np.clip(espectro - fondo - 12.0, 0.0, SUBIDA_MAX_DB))
    ganancia[espectro < espectro.max() - 55.0] = np.minimum(ganancia[espectro < espectro.max() - 55.0], 0.0)
    ganancia[TERCIOS <= 100] = np.minimum(ganancia[TERCIOS <= 100], 1.5)
    return ganancia


def ecualizar(mono: np.ndarray, sr: int, ganancia: np.ndarray) -> np.ndarray:
    if not np.any(np.abs(ganancia) > 0.1):
        return mono
    f = np.concatenate([[0.0], TERCIOS, [sr / 2]])
    g = np.concatenate([[min(0.0, ganancia[0])], ganancia, [min(0.0, ganancia[-1])]])
    fir = firwin2(4097, f, 10.0 ** (g / 20.0), fs=sr)  # linear phase: `same` keeps the voice in sync
    return fftconvolve(mono, fir, mode="same").astype(np.float32)


def nivelar(mono: np.ndarray, sr: int, maximo_db: float) -> np.ndarray:
    """Slow fader ride: brings quiet phrases up and loud ones down, holding its gain through the pauses."""
    salto = 0.02
    db = niveles(mono, sr, 0.4, salto)
    activa = db > np.percentile(db, 95) - 18.0
    if activa.sum() < 10:
        return mono
    x = np.arange(len(db))
    ganancia = np.clip((np.median(db[activa]) - db) * 0.6, -maximo_db, maximo_db)
    ganancia = np.interp(x, x[activa], ganancia[activa])
    return aplicar_ganancia(mono, sr, gaussian_filter1d(ganancia, 0.25 / salto, mode="nearest"), salto)


def expandir_pausas(mono: np.ndarray, sr: int, rango_db: float) -> np.ndarray:
    """Lowers breaths and room between phrases by at most `rango_db`; opens before each word so none is clipped."""
    salto = 0.005
    db = niveles(mono, sr, 0.02, salto)
    umbral = np.percentile(db, 95) - 36.0
    ganancia = np.clip(db - umbral, -rango_db, 0.0)
    ganancia = maximum_filter1d(ganancia, int(0.16 / salto), mode="nearest")
    return aplicar_ganancia(mono, sr, gaussian_filter1d(ganancia, 0.025 / salto, mode="nearest"), salto)


def aplicar_cadena_estudio(mono: np.ndarray, sr: int, cfg: dict, pico_techo: float) -> tuple[np.ndarray, np.ndarray]:
    """Studio vocal chain; returns the voice and the EQ curve applied."""
    y = pb.Pedalboard([pb.HighpassFilter(cutoff_frequency_hz=70.0), pb.HighpassFilter(cutoff_frequency_hz=70.0)])(mono.reshape(1, -1), sr)[0]
    eq = curva_eq(y, sr, cfg["eq"])
    y = nivelar(expandir_pausas(ecualizar(y, sr, eq), sr, cfg["expansor_db"]), sr, cfg["nivelar_db"])
    # The compressor threshold is absolute: bring the voice to a known level first, whatever the recording level was.
    lufs = medir_metricas(y, sr)["lufs"]
    if lufs > -65.0:
        y = y * float(10.0 ** ((-18.0 - lufs) / 20.0))
    board = pb.Pedalboard([
        pb.Compressor(threshold_db=cfg["comp_thresh_db"], ratio=cfg["comp_ratio"], attack_ms=8.0, release_ms=120.0),
        pb.BrickwallLimiter(ceiling_db=pico_techo, release_ms=80.0, true_peak=True),
    ])
    return board(y.reshape(1, -1).astype(np.float32), sr)[0].astype(np.float32), eq


def normalizar_ebu(mono: np.ndarray, sr: int, lufs_objetivo: float, pico_techo: float) -> np.ndarray:
    """Normaliza sonoridad EBU R128 hacia lufs_objetivo respetando pico <= pico_techo."""
    if len(mono) == 0:
        return mono
    y = mono.copy()
    max_lin = 10.0 ** (pico_techo / 20.0)
    limiter = pb.Pedalboard([pb.BrickwallLimiter(ceiling_db=pico_techo - 0.15, release_ms=60.0, true_peak=True)])

    for _ in range(4):
        m = medir_metricas(y, sr)
        if m["lufs"] <= -65.0:
            break
        diff = lufs_objetivo - m["lufs"]
        if abs(diff) <= 0.25 and m["picoDb"] <= pico_techo:
            break
        ganancia = max(-24.0, min(28.0, diff))
        y = y * float(10.0 ** (ganancia / 20.0))
        y = limiter(y.reshape(1, -1), sr)[0].astype(np.float32)

    # Garantía estricta del techo de pico
    pico_actual = float(np.max(np.abs(y))) if len(y) else 0.0
    if pico_actual > max_lin and pico_actual > 0.0:
        y = np.clip(y, -max_lin, max_lin).astype(np.float32)
    return y


def main():
    parser = argparse.ArgumentParser(description="Limpieza y mejora profesional de voz grabada")
    parser.add_argument("entrada", help="Archivo WAV de entrada")
    parser.add_argument("salida", help="Archivo WAV de salida (48 kHz estéreo PCM 24-bit)")
    parser.add_argument("--modo", choices=list(MODOS.keys()), default="estudio")
    parser.add_argument("--lufs", type=float, default=-16.0)
    parser.add_argument("--pico", type=float, default=-1.5)
    parser.add_argument("--skip-denoise", action="store_true", help="Omite noisereduce (si ya corrió deep-filter)")
    args = parser.parse_args()

    in_path = Path(args.entrada).resolve()
    out_path = Path(args.salida).resolve()
    if not in_path.exists():
        print(json.dumps({"ok": False, "error": f"No existe entrada: {in_path}"}), file=sys.stderr)
        sys.exit(1)

    audio, sr = sf.read(str(in_path), always_2d=False)
    mono = to_mono_48k(audio, int(sr))
    if len(mono) == 0:
        print(json.dumps({"ok": False, "error": "Audio vacío"}), file=sys.stderr)
        sys.exit(1)

    antes = medir_metricas(mono, TARGET_SR)
    cfg = MODOS[args.modo]

    motor_denoise = "deepfilter-externo" if args.skip_denoise else "noisereduce"
    if not args.skip_denoise:
        trabajo = reducir_ruido_espectral(mono, TARGET_SR, cfg["prop_decrease"])
    else:
        trabajo = mono

    trabajo, eq = aplicar_cadena_estudio(trabajo, TARGET_SR, cfg, args.pico)
    trabajo = normalizar_ebu(trabajo, TARGET_SR, args.lufs, args.pico)
    despues = medir_metricas(trabajo, TARGET_SR)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    stereo_out = np.column_stack([trabajo, trabajo])
    sf.write(str(out_path), stereo_out, TARGET_SR, subtype="PCM_24")

    reduccion_ruido = round(despues["pisoRuidoDb"] - antes["pisoRuidoDb"], 2)
    # Nota: al normalizar a -16 LUFS el habla sube; la mejora real SNR es (despues_lufs - despues_piso) - (antes_lufs - antes_piso)
    snr_antes = round(antes["lufs"] - antes["pisoRuidoDb"], 2)
    snr_despues = round(despues["lufs"] - despues["pisoRuidoDb"], 2)
    mejora_snr = round(snr_despues - snr_antes, 2)

    reporte = {
        "ok": True,
        "entrada": str(in_path),
        "salida": str(out_path),
        "modo": args.modo,
        "motorDenoise": motor_denoise,
        "motorCadena": "spotify-pedalboard+pyloudnorm",
        "tono": {
            nombre: round(float(eq[(TERCIOS >= a) & (TERCIOS <= b)].mean()), 1)
            for nombre, a, b in (("graves", 80, 200), ("caja", 250, 630), ("claridad", 2000, 5000), ("aire", 8000, 16000))
        },
        "duracionSeg": round(len(trabajo) / TARGET_SR, 3),
        "sampleRate": TARGET_SR,
        "canales": 2,
        "antes": {**antes, "snrEstimadoDb": snr_antes},
        "despues": {**despues, "snrEstimadoDb": snr_despues},
        "mejoraSnrDb": mejora_snr,
        "reduccionRuidoDb": mejora_snr,
        "deltaPisoRuidoDb": reduccion_ruido,
    }
    print(json.dumps(reporte, ensure_ascii=False))


if __name__ == "__main__":
    main()
