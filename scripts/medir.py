"""How alive the centre of a video is: how much it moves, how often something new appears and how full it is.

    python3 medir.py [--borrador] <video> [<video> ...]

The centre leaves out captions and character. A line with a cross means too little movement; --borrador allows a bit
more stillness, because small changes disappear at half resolution.
"""
import json
import os
import subprocess
import sys

import numpy as np

FPS = 30
# Top, bottom, left and right of the centre, as a share of the picture.
CENTRO = {"vertical": (0.22, 0.70, 0.0, 1.0), "horizontal": (0.05, 0.72, 0.05, 0.66)}
QUIETO_MAX, QUIETO_MAX_BORRADOR, MOVIMIENTO_MIN, PARADO_MAX = 25, 30, 2.5, 4


def programa(nombre):
    return os.environ.get(f"TRAMA_{nombre.upper()}_BIN") or nombre


def centros(video):
    """Yields the centre of each frame, small and in grey, without holding the whole video in memory."""
    datos = json.loads(subprocess.check_output([programa("ffprobe"), "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", video]))
    pista = datos["streams"][0]
    forma = "horizontal" if pista["width"] > pista["height"] else "vertical"
    ancho, alto = (320, 180) if forma == "horizontal" else (180, 320)
    arriba, abajo, izquierda, derecha = CENTRO[forma]
    filas, columnas = slice(int(alto * arriba), int(alto * abajo)), slice(int(ancho * izquierda), int(ancho * derecha))
    orden = [programa("ffmpeg"), "-nostdin", "-v", "error", "-i", video, "-vf", f"fps={FPS},scale={ancho}:{alto},format=gray", "-f", "rawvideo", "-"]
    with subprocess.Popen(orden, stdout=subprocess.PIPE) as proceso:
        while len(crudo := proceso.stdout.read(ancho * alto)) == ancho * alto:
            yield np.frombuffer(crudo, np.uint8).reshape(alto, ancho)[filas, columnas].astype(np.int16)


def racha(marcas):
    """Length of the longest run of True."""
    bordes = np.flatnonzero(np.diff(np.concatenate(([0], marcas.astype(np.int8), [0]))))
    return int((bordes[1::2] - bordes[::2]).max()) if len(bordes) else 0


def medir(video):
    cambios, llenos, anterior = [], [], None
    for cuadro in centros(video):
        # Whatever is far from the tone of the left edge is not background.
        llenos.append((np.abs(cuadro - np.median(cuadro[:, :4])) > 18).mean())
        if anterior is not None:
            cambios.append(np.abs(cuadro - anterior).mean())
        anterior = cuadro
    if not cambios:
        raise SystemExit(f"{video} no tiene cuadros suficientes para medir.")
    d = np.array(cambios)
    # Something new: a local maximum well above the usual change; two in less than a fifth of a second are the same one.
    centro = d[1:-1]
    cimas = np.flatnonzero((centro > max(1.5, np.percentile(d, 90))) & (centro >= d[:-2]) & (centro >= d[2:]))
    novedades = int(len(cimas) and 1 + (np.diff(cimas) > 6).sum())
    por_segundo = np.convolve(d, np.full(FPS, 1 / FPS), "same")
    return {"quieto": 100 * (d < 0.25).mean(), "movimiento": d.mean(), "novedades": novedades * 60 * FPS / len(llenos), "lleno": 100 * np.mean(llenos), "parado": racha(por_segundo < 0.5) / FPS}


def main(argumentos):
    videos = [a for a in argumentos if not a.startswith("--")]
    if not videos:
        raise SystemExit(__doc__)
    tope = QUIETO_MAX_BORRADOR if "--borrador" in argumentos else QUIETO_MAX
    for video in videos:
        m = medir(video)
        print(f"{os.path.basename(video)}: quieto {m['quieto']:.0f} %, movimiento {m['movimiento']:.2f}, novedades por minuto {m['novedades']:.0f}, lleno {m['lleno']:.0f} %, tramo parado {m['parado']:.1f} s")
        if m["quieto"] > tope or m["movimiento"] < MOVIMIENTO_MIN or m["parado"] > PARADO_MAX:
            print(f"✘ poco movimiento: se busca quieto hasta {tope} %, movimiento desde {MOVIMIENTO_MIN} y tramos parados de hasta {PARADO_MAX} s.")


if __name__ == "__main__":
    main(sys.argv[1:])
