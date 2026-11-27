# Comprueba y controla el balance de volumen entre voz y música en los cortos Cartoon 3D.
#
# Mide la mezcla y las pistas separadas (pista_voz.wav, pista_musica.wav, pista_efectos.wav, mezcla.wav):
#   - Sonoridad integrada del máster (LUFS) y pico real (dBTP).
#   - Margen voz/música durante el habla (con las palabras de plan-sonido.json o detectando actividad vocal).
#   - Ventanas deslizantes de 1 s durante el habla para atrapar picos locales donde la música tape la voz.
#
# Con --corregir (o --fix), atenúa la pista de música (ajuste global y recorte suave en ventanas con pico),
# vuelve a sumar voz + música + efectos, remasteriza a -15 LUFS / <= -1.2 dBTP, actualiza los WAV e informe.json,
# y opcionalmente remuxea el audio corregido en un MP4 existente (--remux <video.mp4>).
#
# Uso:
#   python comprobar-sonido.py <carpeta-sonido> [--plan plan-sonido.json]
#                              [--corregir | --fix] [--remux video.mp4]
#                              [--min-margen 16.0] [--objetivo-margen 19.0]
#                              [--max-ventana -12.0] [--lufs -15.0] [--pico -1.0] [--json]
import argparse
import json
import os
import subprocess
import sys

import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "sonido"))
from dsp import SR, dbg, fades, integrated, lra, ns, read_wav, st, true_peak, write_wav
from mezcla import CEIL_DBTP, limiter, lufs, speech_spans

FFMPEG = "/opt/homebrew/bin/ffmpeg" if os.path.exists("/opt/homebrew/bin/ffmpeg") else "ffmpeg"


def detectar_habla(voz, words=None):
    N = voz.shape[1]
    mask = np.zeros(N, dtype=bool)
    if words:
        for s_t, e_t in speech_spans(words):
            mask[max(0, ns(s_t)):min(N, ns(e_t))] = True
        if mask.sum() >= ns(0.4):
            return mask
    # Detección por energía vocal cuando no hay plan-sonido.json con palabras.
    mono = voz.mean(0)
    win = ns(0.1)
    hop = ns(0.05)
    if N < win:
        return np.ones(N, dtype=bool)
    rms = np.array([np.sqrt(np.mean(mono[i:i + win] ** 2)) for i in range(0, N - win + 1, hop)])
    pico = float(rms.max())
    if pico <= 1e-6:
        return mask
    umbral = pico * dbg(-28.0)
    for k, val in enumerate(rms):
        if val >= umbral:
            a = k * hop
            mask[a:min(N, a + win)] = True
    return mask


def medir(voz, musica, efectos, mezcla, words, args):
    N = mezcla.shape[1]
    lufs_mix = lufs(mezcla)
    pico_mix = float(true_peak(mezcla))
    lra_mix = float(lra(mezcla))
    lufs_voz = lufs(voz)
    lufs_mus = lufs(musica)
    lufs_sfx = lufs(efectos)

    hay_voz = lufs_voz > -65.0
    hay_mus = lufs_mus > -65.0

    voz_habla = lufs_voz
    mus_habla = lufs_mus
    margen = None
    peor_rel = None
    peor_t = None
    ventanas_altas = []

    if hay_voz and hay_mus:
        mask = detectar_habla(voz, words)
        if mask.sum() >= ns(0.4):
            vh = lufs(voz[:, mask])
            mh = lufs(musica[:, mask])
            if vh > -65.0:
                voz_habla = vh
            if mh > -65.0:
                mus_habla = mh
        if voz_habla > -65.0 and mus_habla > -65.0:
            margen = round(voz_habla - mus_habla, 2)

        win = ns(1.0)
        hop = ns(0.5)
        for i in range(0, max(1, N - win + 1), hop):
            j = min(N, i + win)
            if j - i < ns(0.4):
                continue
            if mask[i:j].mean() < 0.5:
                continue
            vw = lufs(voz[:, i:j])
            mw = lufs(musica[:, i:j])
            if vw > max(-50.0, voz_habla - 15.0) and mw > -65.0:
                rel = round(mw - vw, 2)
                if peor_rel is None or rel > peor_rel:
                    peor_rel = rel
                    peor_t = round(i / SR, 2)
                if rel > args.max_ventana:
                    ventanas_altas.append({"t": round(i / SR, 2), "rel": rel, "voz": round(vw, 2), "musica": round(mw, 2)})

    errores = []
    avisos = []
    if abs(lufs_mix - args.lufs) > 1.0:
        errores.append(f"Sonoridad {lufs_mix:.2f} LUFS (objetivo {args.lufs:.1f} ± 1.0).")
    if pico_mix > args.pico + 0.05:
        errores.append(f"Pico real {pico_mix:.2f} dBTP (máximo {args.pico:.1f}).")
    if margen is not None:
        if margen < args.min_margen:
            errores.append(
                f"Música demasiado alta bajo la voz: margen {margen:.2f} LU "
                f"(voz {voz_habla:.2f}, música {mus_habla:.2f}; mínimo {args.min_margen:.1f} LU)."
            )
        elif margen < args.objetivo_margen - 1.5:
            avisos.append(f"Música ligeramente presente bajo la voz (margen {margen:.2f} LU; ideal ≥ {args.objetivo_margen:.1f} LU).")
    if peor_rel is not None and peor_rel > args.max_ventana:
        errores.append(
            f"Pico de música sobre la voz en {peor_t:.2f} s ({peor_rel:+.2f} LU respecto a la voz; máximo {args.max_ventana:+.1f} LU)."
        )

    return {
        "ok": len(errores) == 0,
        "lufs": round(lufs_mix, 2),
        "picoReal": round(pico_mix, 2),
        "lra": round(lra_mix, 2),
        "voz": round(lufs_voz, 2),
        "vozHabla": round(voz_habla, 2),
        "musica": round(lufs_mus, 2),
        "musicaBajoVoz": round(mus_habla, 2),
        "efectos": round(lufs_sfx, 2),
        "margenVozMusica": margen,
        "peorVentanaRel": peor_rel,
        "peorVentanaT": peor_t,
        "ventanasAltas": ventanas_altas,
        "errores": errores,
        "avisos": avisos,
    }


def corregir_mezcla(voz, musica, efectos, words, medicion, args):
    N = voz.shape[1]
    mus = musica.copy()
    ajuste_global = 0.0

    # 1) Ajuste global si el margen medio bajo la voz está por debajo del mínimo.
    if medicion["margenVozMusica"] is not None and medicion["margenVozMusica"] < args.min_margen:
        ajuste_global = medicion["margenVozMusica"] - args.objetivo_margen
        mus = mus * dbg(ajuste_global)

    # 2) Recorte suave localizado si aún quedan ventanas de 1 s donde la música se acerque demasiado a la voz.
    mask = detectar_habla(voz, words)
    curva_db = np.zeros(N)
    win = ns(1.0)
    hop = ns(0.5)
    objetivo_ventana = args.max_ventana - 1.0
    for i in range(0, max(1, N - win + 1), hop):
        j = min(N, i + win)
        if j - i < ns(0.4) or mask[i:j].mean() < 0.5:
            continue
        vw = lufs(voz[:, i:j])
        mw = lufs(mus[:, i:j])
        if vw > max(-50.0, medicion["vozHabla"] - 15.0) and mw > -65.0:
            rel = mw - vw
            if rel > args.max_ventana:
                delta = objetivo_ventana - rel
                curva_db[i:j] = np.minimum(curva_db[i:j], delta)
    ajuste_local_min = float(curva_db.min())
    if ajuste_local_min < -0.1:
        curva_db = ndimage.uniform_filter1d(curva_db, ns(0.4), mode="nearest")
        mus = mus * dbg(curva_db)[None, :]

    # 3) Remasterizar a TARGET_LUFS con limitador de pico real.
    mix0 = voz + mus + efectos
    base_lufs = lufs(mix0)
    G_ = (args.lufs - base_lufs) if base_lufs > -70.0 else 0.0
    ceil_db = min(CEIL_DBTP, args.pico - 0.2)
    y = mix0
    for _ in range(6):
        y, _ = limiter(mix0 * dbg(G_), ceil_db=ceil_db)
        L = lufs(y)
        if abs(L - args.lufs) < 0.02:
            break
        G_ += args.lufs - L
    y = fades(y, 0.0, 0.03)
    gain = dbg(G_)
    return voz * gain, mus * gain, efectos * gain, y, round(ajuste_global, 2), round(ajuste_local_min, 2)


def remux_video(video_path, wav_path):
    tmp = f"{video_path}.audio-fix.mp4"
    subprocess.run(
        [
            FFMPEG, "-nostdin", "-v", "error", "-y",
            "-i", video_path, "-i", wav_path,
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-movflags", "+faststart",
            tmp,
        ],
        check=True,
    )
    os.replace(tmp, video_path)


def cargar_stems(carpeta):
    def leer(nombre, fallback_n=None):
        p = os.path.join(carpeta, nombre)
        if not os.path.exists(p):
            if fallback_n is None:
                raise FileNotFoundError(f"Falta {p}")
            return np.zeros((2, fallback_n))
        x, sr = read_wav(p)
        if sr != SR:
            raise ValueError(f"{nombre} está a {sr} Hz (esperado {SR} Hz).")
        return st(x)

    mezcla = leer("mezcla.wav")
    N = mezcla.shape[1]
    voz = leer("pista_voz.wav", N)
    musica = leer("pista_musica.wav", N)
    efectos = leer("pista_efectos.wav", N)
    # Igualar longitud exacta
    def ajustar(x):
        if x.shape[1] == N:
            return x
        out = np.zeros((2, N))
        m = min(N, x.shape[1])
        out[:, :m] = x[:, :m]
        return out
    return ajustar(voz), ajustar(musica), ajustar(efectos), mezcla


def main():
    p = argparse.ArgumentParser(description="Comprueba y controla el balance voz/música de un corto Cartoon 3D.")
    p.add_argument("carpeta", help="Carpeta con mezcla.wav, pista_voz.wav, pista_musica.wav y pista_efectos.wav")
    p.add_argument("--plan", default=None, help="Ruta opcional a plan-sonido.json (para tiempos exactos de palabras)")
    p.add_argument("--corregir", "--fix", dest="corregir", action="store_true", help="Atenúa la música y remasteriza si excede los límites")
    p.add_argument("--remux", default=None, help="MP4 opcional donde remuxear la mezcla corregida")
    p.add_argument("--min-margen", type=float, default=16.0, help="Margen mínimo voz - música durante el habla en LU (defecto: 16.0)")
    p.add_argument("--objetivo-margen", type=float, default=19.0, help="Margen objetivo al corregir en LU (defecto: 19.0)")
    p.add_argument("--max-ventana", type=float, default=-12.0, help="Máximo nivel relativo de música en cualquier ventana de 1 s de habla (defecto: -12.0)")
    p.add_argument("--lufs", type=float, default=-15.0, help="Sonoridad objetivo del máster en LUFS (defecto: -15.0)")
    p.add_argument("--pico", type=float, default=-1.0, help="Pico real máximo permitido en dBTP (defecto: -1.0)")
    p.add_argument("--json", dest="as_json", action="store_true", help="Imprimir resultado en JSON")
    args = p.parse_args()

    words = None
    if args.plan and os.path.exists(args.plan):
        plan = json.load(open(args.plan, encoding="utf-8"))
        words = plan.get("palabras") or None

    voz, musica, efectos, mezcla = cargar_stems(args.carpeta)
    res = medir(voz, musica, efectos, mezcla, words, args)
    res["corregido"] = False
    res["ajusteMusicaDb"] = 0.0
    res["ajusteLocalMinDb"] = 0.0

    if args.corregir and not res["ok"]:
        voz2, mus2, sfx2, mix2, aj_g, aj_l = corregir_mezcla(voz, musica, efectos, words, res, args)
        write_wav(os.path.join(args.carpeta, "pista_voz.wav"), voz2)
        write_wav(os.path.join(args.carpeta, "pista_musica.wav"), mus2)
        write_wav(os.path.join(args.carpeta, "pista_efectos.wav"), sfx2)
        write_wav(os.path.join(args.carpeta, "mezcla.wav"), mix2)
        res = medir(voz2, mus2, sfx2, mix2, words, args)
        res["corregido"] = True
        res["ajusteMusicaDb"] = aj_g
        res["ajusteLocalMinDb"] = aj_l

        inf_path = os.path.join(args.carpeta, "informe.json")
        inf = json.load(open(inf_path, encoding="utf-8")) if os.path.exists(inf_path) else {}
        inf.update({
            "lufs": res["lufs"],
            "picoReal": res["picoReal"],
            "lra": res["lra"],
            "vozFinal": res["voz"],
            "musica": res["musica"],
            "musicaBajoVoz": res["musicaBajoVoz"],
            "margenVozMusica": res["margenVozMusica"],
            "efectos": res["efectos"],
            "ajusteMusicaDb": aj_g,
            "corregido": True,
        })
        json.dump(inf, open(inf_path, "w", encoding="utf-8"), indent=1)

        if args.remux:
            remux_video(args.remux, os.path.join(args.carpeta, "mezcla.wav"))
            res["remux"] = args.remux

    if args.as_json:
        print(json.dumps(res, ensure_ascii=False))
    else:
        margen_str = f"{res['margenVozMusica']:.2f} LU" if res["margenVozMusica"] is not None else "n/a"
        peor_str = f"{res['peorVentanaRel']:+.2f} LU @ {res['peorVentanaT']:.2f} s" if res["peorVentanaRel"] is not None else "n/a"
        print(f"MÁSTER  {res['lufs']:.2f} LUFS · pico {res['picoReal']:.2f} dBTP · LRA {res['lra']:.2f} LU")
        print(f"BALANCE voz {res['vozHabla']:.2f} LUFS · música bajo voz {res['musicaBajoVoz']:.2f} LUFS · margen {margen_str} · peor ventana {peor_str}")
        if res["corregido"]:
            print(f"CONTROL música ajustada ({res['ajusteMusicaDb']:+.2f} dB global, {res['ajusteLocalMinDb']:+.2f} dB local) y remasterizada.")
        for e in res["errores"]:
            print(f"✘ {e}")
        for a in res["avisos"]:
            print(f"⚠ {a}")
        if res["ok"]:
            print("✔ Balance voz/música dentro de rango.")

    sys.exit(0 if res["ok"] else 1)


if __name__ == "__main__":
    main()
