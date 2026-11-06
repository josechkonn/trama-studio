#!/usr/bin/env python3
"""Comprobación de dinamismo para TRAMA Studio (sin dependencias: solo Python + ffmpeg opcional).

Mide si un video o una secuencia de fotogramas tiene el ritmo de un explicativo 3D moderno:
algo cambia de forma visible cada medio segundo, no hay tramos muertos, hay golpes de ritmo
(roturas, giros, piezas que salen, cortes) y, con telemetría, que las piezas del modelo se
mueven de verdad (no solo la cámara).

Usos:
  python3 dinamismo.py video <video.mp4> [--fps 4] [--recorte x,y,w,h] [--desde s] [--hasta s]
  python3 dinamismo.py fotogramas <dir_o_lista_png...> --fps 4         (orden alfabético = orden temporal)
  python3 dinamismo.py telemetria <telemetria.jsonl>                   (líneas TRAMA_MOTION del render)
  python3 dinamismo.py tira <salida.png> <png1> <png2> ... [--alto 360] (tira de contacto para la IA)

Imprime JSON con métricas, "passed" e "issues" (en español, accionables).
"""
from __future__ import annotations

import glob
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from auditar_render_3d import png_rgb  # noqa: E402

# Umbrales calibrados con el video de referencia (explicativo vertical de batería de laptop):
# allí la actividad media ronda 10-20, el tramo quieto más largo < 1 s y hay ~1.5 golpes/s.
UMBRAL_QUIETO = 1.6          # diferencia media de luma (0-255) por muestra por debajo de la cual "no pasa nada"
TRAMO_MUERTO_MAX = 1.5       # segundos seguidos sin cambio visible que se toleran
GOLPES_MIN_POR_SEG = 0.45    # eventos de ritmo mínimos por segundo
ACTIVIDAD_MIN = 2.2          # actividad media mínima


# ─────────────────────────────── utilidades de imagen ───────────────────────────────
def luma_grid(path: str, cols: int = 96):
    w, h, bpp, px = png_rgb(Path(path))
    rows = max(1, round(cols * h / w))
    out = []
    for gy in range(rows):
        y = min(h - 1, int((gy + .5) * h / rows))
        base = y * w
        row = []
        for gx in range(cols):
            x = min(w - 1, int((gx + .5) * w / cols))
            i = (base + x) * bpp
            row.append(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2])
        out.append(row)
    return out


def diff(a, b):
    tot = 0.0
    n = 0
    cells = [[0.0] * 3 for _ in range(3)]
    counts = [[0] * 3 for _ in range(3)]
    rows, cols = len(a), len(a[0])
    for y in range(rows):
        for x in range(cols):
            d = abs(a[y][x] - b[y][x])
            tot += d
            n += 1
            cy, cx = min(2, y * 3 // rows), min(2, x * 3 // cols)
            cells[cy][cx] += d
            counts[cy][cx] += 1
    zonas = [cells[i][j] / max(1, counts[i][j]) for i in range(3) for j in range(3)]
    return tot / max(1, n), zonas


def analizar_serie(paths: list[str], fps: float):
    grids = [luma_grid(p) for p in paths]
    dt = 1 / fps
    serie = []
    for i in range(1, len(grids)):
        d, zonas = diff(grids[i - 1], grids[i])
        activas = sum(1 for z in zonas if z > UMBRAL_QUIETO * 1.5)
        serie.append({"t": round(i * dt, 3), "cambio": round(d, 2), "zonasActivas": activas})
    return serie


def metricas(serie, fps: float, etiqueta: str = ""):
    if not serie:
        return {"passed": False, "issues": ["no hay suficientes fotogramas para medir movimiento"]}
    dt = 1 / fps
    cambios = [s["cambio"] for s in serie]
    media = sum(cambios) / len(cambios)
    orden = sorted(cambios)
    mediana = orden[len(orden) // 2]
    # tramos muertos
    muerto = maximo = 0.0
    inicio_max = 0.0
    for s in serie:
        if s["cambio"] < UMBRAL_QUIETO:
            muerto += dt
            if muerto > maximo:
                maximo, inicio_max = muerto, s["t"] - muerto + dt
        else:
            muerto = 0.0
    quieto_pct = sum(1 for c in cambios if c < UMBRAL_QUIETO) / len(cambios)
    # golpes: picos locales claramente por encima del nivel típico
    umbral_golpe = max(UMBRAL_QUIETO * 3, mediana * 1.8)
    golpes = []
    for i, c in enumerate(cambios):
        prev = cambios[i - 1] if i else 0
        nxt = cambios[i + 1] if i + 1 < len(cambios) else 0
        if c >= umbral_golpe and c >= prev and c >= nxt:
            golpes.append(serie[i]["t"])
    duracion = len(serie) * dt
    gps = len(golpes) / max(dt, duracion)
    variedad = math.sqrt(sum((c - media) ** 2 for c in cambios) / len(cambios))
    zonas_media = sum(s["zonasActivas"] for s in serie) / len(serie)
    issues = []
    if maximo > TRAMO_MUERTO_MAX:
        issues.append(f"tramo muerto de {maximo:.1f}s desde {inicio_max:.1f}s{(' en ' + etiqueta) if etiqueta else ''}: añade un golpe (giro, pieza que sale, corte, macro)")
    if media < ACTIVIDAD_MIN:
        issues.append(f"actividad visual baja ({media:.1f}): anima piezas, no solo la cámara")
    # El movimiento continuo intenso (partículas que fluyen, cámara en vuelo) compensa tener menos golpes sueltos.
    if duracion >= 2 and (gps < GOLPES_MIN_POR_SEG * .5 or (gps < GOLPES_MIN_POR_SEG and media < 6)):
        issues.append(f"pocos golpes de ritmo ({gps:.2f}/s, mínimo {GOLPES_MIN_POR_SEG}): sincroniza eventos con palabras clave")
    if zonas_media < 1.5 and media >= ACTIVIDAD_MIN:
        issues.append("el movimiento se concentra en una zona pequeña: involucra más del cuadro (cámara o piezas que viajan)")
    return {
        "duracion": round(duracion, 2), "muestrasPorSegundo": fps,
        "actividadMedia": round(media, 2), "actividadMediana": round(mediana, 2), "variedad": round(variedad, 2),
        "tiempoQuietoPct": round(quieto_pct, 3), "tramoMuertoMax": round(maximo, 2),
        "golpes": len(golpes), "golpesPorSegundo": round(gps, 2), "momentosGolpe": golpes[:40],
        "zonasActivasMedia": round(zonas_media, 2),
        "passed": not issues, "issues": issues,
    }


# ─────────────────────────────── telemetría de piezas ───────────────────────────────
def _ang(q1, q2):
    d = abs(sum(a * b for a, b in zip(q1, q2)))
    return math.degrees(2 * math.acos(min(1.0, d)))


def analizar_telemetria(lineas):
    por_escena: dict[str, list] = {}
    for l in lineas:
        l = l.strip()
        if not l:
            continue
        if "TRAMA_MOTION " in l:
            l = l[l.index("TRAMA_MOTION ") + len("TRAMA_MOTION "):]
        try:
            r = json.loads(l)
        except Exception:
            continue
        por_escena.setdefault(r["scene"], []).append(r)
    out = []
    for escena, filas in por_escena.items():
        filas = sorted({f["frame"]: f for f in filas}.values(), key=lambda f: f["frame"])
        if len(filas) < 3:
            out.append({"scene": escena, "passed": False, "issues": ["telemetría insuficiente (menos de 3 muestras)"]})
            continue
        radio = max(1e-3, filas[0].get("radius", 1))
        nombres = {}
        for f in filas:
            for p in f["partes"]:
                nombres.setdefault(p["n"], []).append((f["t"], p))
        recorridos, giros, apariciones = {}, {}, 0
        moviendo_por_muestra = [0] * len(filas)
        idx_t = {f["t"]: i for i, f in enumerate(filas)}
        for n, hist in nombres.items():
            recorrido = 0.0
            giro_max = 0.0
            p0 = hist[0][1]
            for (t0, a), (t1, b) in zip(hist, hist[1:]):
                d = math.dist(a["p"], b["p"]) / radio
                g = _ang(a["q"], b["q"])
                recorrido += d
                if d > .01 or g > 2:
                    moviendo_por_muestra[idx_t[t1]] += 1
                if a.get("v", True) != b.get("v", True):
                    apariciones += 1
            for _, b in hist:
                giro_max = max(giro_max, _ang(p0["q"], b["q"]))
            desplaz = max(math.dist(p0["p"], b["p"]) for _, b in hist) / radio
            recorridos[n] = (recorrido, desplaz)
            giros[n] = giro_max
        total = max(1, len(nombres))
        moviles = [n for n, (r, d) in recorridos.items() if d > .03 or giros[n] > 8]
        separacion = max((d for _, d in recorridos.values()), default=0)
        giro = max(giros.values(), default=0)
        # eventos: subidas bruscas en la cantidad de piezas en movimiento
        eventos = 0
        for i in range(1, len(moviendo_por_muestra)):
            if moviendo_por_muestra[i] >= max(2, moviendo_por_muestra[i - 1] * 1.6 + 1):
                eventos += 1
        camaras = sorted({f.get("camera", {}).get("type") for f in filas if f.get("camera")} - {None})
        dur = max(1e-3, filas[-1]["t"] - filas[0]["t"])
        issues = []
        frac = len(moviles) / total
        if frac < .25:
            issues.append(f"solo {len(moviles)} de {total} piezas se mueven: separa, gira o desplaza piezas (vista explosionada, tapa que se abre, tornillos)")
        if giro < 25 and separacion < .25:
            issues.append(f"sin transformaciones grandes (giro máx {giro:.0f}°, separación máx {separacion:.2f} radios): añade un giro de 90°+ o una descomposición")
        if eventos / dur < .25 and dur > 2:
            issues.append(f"pocos eventos de piezas ({eventos} en {dur:.1f}s): encadena acciones al ritmo de la voz")
        if len(camaras) < 2 and dur > 3:
            issues.append("la cámara usa un solo tipo de movimiento: combina macro, revelación, barrido o vuelta en camera-plan.json")
        out.append({"scene": escena, "muestras": len(filas), "piezas": total, "piezasMoviles": len(moviles),
                    "fraccionMovil": round(frac, 3), "giroMaxGrados": round(giro, 1), "separacionMaxRadios": round(separacion, 3),
                    "eventosPiezas": eventos, "eventosPorSegundo": round(eventos / dur, 2), "aparicionesDesapariciones": apariciones,
                    "tiposCamara": camaras, "passed": not issues, "issues": issues})
    return {"passed": bool(out) and all(o["passed"] for o in out), "scenes": out}


# ─────────────────────────────── tira de contacto ───────────────────────────────
def escribir_png(path: str, w: int, h: int, rgb: bytearray):
    raw = bytearray()
    stride = w * 3
    for y in range(h):
        raw.append(0)
        raw += rgb[y * stride:(y + 1) * stride]
    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    Path(path).write_bytes(png)


def tira(salida: str, paths: list[str], alto: int = 360):
    """Une fotogramas en horizontal (reducidos por vecino más cercano) separados por 6 px."""
    imgs = []
    for p in paths:
        w, h, bpp, px = png_rgb(Path(p))
        nw = max(1, round(w * alto / h))
        out = bytearray(nw * alto * 3)
        for y in range(alto):
            sy = min(h - 1, int(y * h / alto))
            for x in range(nw):
                sx = min(w - 1, int(x * w / nw))
                i = (sy * w + sx) * bpp
                o = (y * nw + x) * 3
                out[o:o + 3] = px[i:i + 3]
        imgs.append((nw, out))
    gap = 6
    total = sum(w for w, _ in imgs) + gap * (len(imgs) - 1)
    canvas = bytearray([18, 18, 22] * (total * alto))
    x0 = 0
    for nw, data in imgs:
        for y in range(alto):
            o = (y * total + x0) * 3
            canvas[o:o + nw * 3] = data[y * nw * 3:(y + 1) * nw * 3]
        x0 += nw + gap
    escribir_png(salida, total, alto, canvas)
    return {"tira": salida, "fotogramas": len(paths), "ancho": total, "alto": alto}


# ─────────────────────────────── video ───────────────────────────────
def extraer(video: str, fps: float, recorte: str | None, desde: float | None, hasta: float | None, ancho: int = 320):
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg no está instalado (brew install ffmpeg)")
    tmp = tempfile.mkdtemp(prefix="trama-dinamismo-")
    filtros = []
    if recorte:
        x, y, w, h = recorte.split(",")
        filtros.append(f"crop={w}:{h}:{x}:{y}")
    filtros += [f"fps={fps}", f"scale={ancho}:-2"]
    cmd = ["ffmpeg", "-v", "error"]
    if desde is not None:
        cmd += ["-ss", str(desde)]
    if hasta is not None:
        cmd += ["-to", str(hasta)]
    cmd += ["-i", video, "-vf", ",".join(filtros), "-pix_fmt", "rgb24", os.path.join(tmp, "f_%05d.png")]
    subprocess.run(cmd, check=True)
    return tmp, sorted(glob.glob(os.path.join(tmp, "f_*.png")))


def _arg(args, nombre, defecto=None, tipo=str):
    if nombre in args:
        i = args.index(nombre)
        v = args[i + 1]
        del args[i:i + 2]
        return tipo(v)
    return defecto


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        raise SystemExit(2)
    modo = args.pop(0)
    if modo == "video":
        fps = _arg(args, "--fps", 4.0, float)
        recorte = _arg(args, "--recorte")
        desde = _arg(args, "--desde", None, float)
        hasta = _arg(args, "--hasta", None, float)
        tmp, frames = extraer(args[0], fps, recorte, desde, hasta)
        try:
            res = metricas(analizar_serie(frames, fps), fps, Path(args[0]).name)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    elif modo == "fotogramas":
        fps = _arg(args, "--fps", 4.0, float)
        paths = []
        for a in args:
            paths += sorted(glob.glob(os.path.join(a, "*.png"))) if os.path.isdir(a) else [a]
        res = metricas(analizar_serie(paths, fps), fps)
    elif modo == "telemetria":
        lineas = Path(args[0]).read_text(encoding="utf-8").splitlines()
        res = analizar_telemetria(lineas)
    elif modo == "tira":
        alto = _arg(args, "--alto", 360, int)
        res = tira(args[0], args[1:], alto)
        res["passed"] = True
    else:
        raise SystemExit(f"modo desconocido: {modo}")
    print(json.dumps(res, ensure_ascii=False))
    if res.get("passed") is False:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
