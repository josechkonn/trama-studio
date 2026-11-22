#!/usr/bin/env python3
"""
Mejora profesional de voz grabada (estilo micrófono de estudio) usando librerías open-source:
  - Spotify Pedalboard (Highpass, NoiseGate, EQ vocal broadcast, Compressor, Limiter)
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
from scipy.signal import resample_poly

TARGET_SR = 48000

MODOS = {
    "suave": {
        "prop_decrease": 0.55,
        "gate_db": -44.0,
        "low_shelf_db": 1.5,
        "mud_cut_db": -2.2,
        "presence_db": 2.0,
        "air_db": 1.2,
        "comp_thresh_db": -20.0,
        "comp_ratio": 2.5,
    },
    "estudio": {
        "prop_decrease": 0.78,
        "gate_db": -40.0,
        "low_shelf_db": 1.8,
        "mud_cut_db": -2.8,
        "presence_db": 2.6,
        "air_db": 1.5,
        "comp_thresh_db": -18.0,
        "comp_ratio": 3.0,
    },
    "agresivo": {
        "prop_decrease": 0.92,
        "gate_db": -36.0,
        "low_shelf_db": 2.0,
        "mud_cut_db": -3.2,
        "presence_db": 3.0,
        "air_db": 1.8,
        "comp_thresh_db": -16.0,
        "comp_ratio": 3.5,
    },
}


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


def aplicar_cadena_estudio(mono: np.ndarray, sr: int, cfg: dict, pico_techo: float) -> np.ndarray:
    """Aplica la cadena de micrófono broadcast usando Spotify Pedalboard."""
    board = pb.Pedalboard([
        pb.HighpassFilter(cutoff_frequency_hz=80.0),
        pb.NoiseGate(
            threshold_db=cfg["gate_db"],
            ratio=2.2,
            attack_ms=6.0,
            release_ms=130.0,
        ),
        pb.LowShelfFilter(cutoff_frequency_hz=150.0, gain_db=cfg["low_shelf_db"], q=0.7),
        pb.PeakFilter(cutoff_frequency_hz=320.0, gain_db=cfg["mud_cut_db"], q=1.4),
        pb.PeakFilter(cutoff_frequency_hz=3200.0, gain_db=cfg["presence_db"], q=1.1),
        pb.HighShelfFilter(cutoff_frequency_hz=9500.0, gain_db=cfg["air_db"], q=0.7),
        pb.Compressor(
            threshold_db=cfg["comp_thresh_db"],
            ratio=cfg["comp_ratio"],
            attack_ms=10.0,
            release_ms=110.0,
        ),
        pb.BrickwallLimiter(ceiling_db=pico_techo, release_ms=80.0, true_peak=True),
    ])
    out = board(mono.reshape(1, -1), sr)
    return out[0].astype(np.float32)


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

    trabajo = aplicar_cadena_estudio(trabajo, TARGET_SR, cfg, args.pico)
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
