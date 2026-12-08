"""
Where the subject is in each frame, so the montage can place the words in the free space around it.

    python -E -s -B espacio-texto.py < {"frames": ["/a.jpg", ...]}

Segments the main subject (person or object) with rembg `isnet-general-use` and answers, per frame, in fractions of
the frame: `cobertura` (share of the frame the subject covers), `caja` [x0, y0, x1, y1] of the subject, `centro`
[x, y] of its mass, `cabeza` [x0, y0, x1, y1] (the top part of the subject: a head when it is a person), `rejilla`
(6 columns × 4 rows, subject share per cell) and `fondo` (6 columns × 6 rows, `[mean_luma, p90_luma, edge_share]`
in `[0, 1]` from the frame). An empty mask gives cobertura 0 and no box.
"""
import json
import sys

import numpy as np
from PIL import Image

ANCHO = 384
COLUMNAS, FILAS = 6, 4
COLUMNAS_FONDO, FILAS_FONDO = 6, 6


def rejilla_fondo(im) -> list:
    """6x6 luminance and local-texture summary per cell: [mean_luma, p90_luma, edge_share] in [0, 1]."""
    luma = np.asarray(im.convert("L"), dtype=np.float32) / 255.0
    alto, ancho = luma.shape
    gx = np.abs(np.diff(luma, axis=1, prepend=luma[:, :1]))
    gy = np.abs(np.diff(luma, axis=0, prepend=luma[:1, :]))
    grad = np.maximum(gx, gy)
    filas = []
    for f in range(FILAS_FONDO):
        y0, y1 = f * alto // FILAS_FONDO, (f + 1) * alto // FILAS_FONDO
        fila = []
        for c in range(COLUMNAS_FONDO):
            x0, x1 = c * ancho // COLUMNAS_FONDO, (c + 1) * ancho // COLUMNAS_FONDO
            parche = luma[y0:y1, x0:x1]
            gparche = grad[y0:y1, x0:x1]
            if parche.size == 0:
                fila.append([0.0, 0.0, 0.0])
                continue
            fila.append([
                round(float(parche.mean()), 3),
                round(float(np.percentile(parche, 90)), 3),
                round(float((gparche > 0.08).mean()), 3),
            ])
        filas.append(fila)
    return filas


def silueta_vec(sujeto, max_celdas: int = 48, filas_objetivo: int = 24) -> list:
    """Bounded run rectangles of the subject mask, as fractions of the frame.

    The montage uses these as a real vector occlusion (ASS \\iclip) for the «behind the subject» depth styles, so the
    shape stays a faithful silhouette instead of a fake rectangle. Rows are sampled, horizontal runs are merged across
    small gaps, and when there are still too many cells only the largest are kept: detail is bounded and deterministic.
    """
    alto, ancho = sujeto.shape
    filas = max(1, min(filas_objetivo, alto))
    celdas = []
    for i in range(filas):
        y0 = int(round(i * alto / filas))
        y1 = int(round((i + 1) * alto / filas))
        fila = sujeto[y0:y1].any(axis=0)
        runs = []
        x = 0
        while x < ancho:
            if not fila[x]:
                x += 1
                continue
            x0 = x
            while x < ancho and fila[x]:
                x += 1
            x1 = x
            runs.append([x0, x1])
        # Merge runs separated by a hair, so the mask's antialiasing does not spray tiny cells.
        unidos = []
        for x0, x1 in runs:
            if unidos and x0 - unidos[-1][1] <= 3:
                unidos[-1][1] = x1
            else:
                unidos.append([x0, x1])
        for x0, x1 in unidos:
            celdas.append([x0 / ancho, y0 / alto, x1 / ancho, y1 / alto])
    if len(celdas) > max_celdas:
        celdas.sort(key=lambda c: (c[2] - c[0]) * (c[3] - c[1]), reverse=True)
        celdas = celdas[:max_celdas]
    celdas.sort(key=lambda c: (c[1], c[0]))
    return [[round(v, 3) for v in c] for c in celdas]


def analizar(sesion, remove, ruta: str) -> dict:
    im = Image.open(ruta).convert("RGB")
    im.thumbnail((ANCHO, ANCHO * 2))
    fondo = rejilla_fondo(im)
    mascara = np.asarray(remove(im, session=sesion, only_mask=True, post_process_mask=True), dtype=np.float32) / 255.0
    sujeto = mascara > 0.5
    alto, ancho = sujeto.shape
    cobertura = float(sujeto.mean())
    rejilla = [[round(float(sujeto[f * alto // FILAS:(f + 1) * alto // FILAS, c * ancho // COLUMNAS:(c + 1) * ancho // COLUMNAS].mean()), 3)
                for c in range(COLUMNAS)] for f in range(FILAS)]
    if cobertura < 0.005:
        return {"cobertura": 0.0, "caja": None, "centro": None, "cabeza": None, "rejilla": rejilla, "fondo": fondo}
    filas = np.where(sujeto.any(axis=1))[0]
    cols = np.where(sujeto.any(axis=0))[0]
    y0, y1, x0, x1 = int(filas[0]), int(filas[-1]) + 1, int(cols[0]), int(cols[-1]) + 1
    ys, xs = np.nonzero(sujeto)
    # The head: the top of the subject, as tall as the subject is wide up there (at most a third of the subject).
    banda = sujeto[y0:y0 + max(1, (y1 - y0) // 3)]
    cols_banda = np.where(banda.any(axis=0))[0]
    hx0, hx1 = int(cols_banda[0]), int(cols_banda[-1]) + 1
    hy1 = y0 + min((y1 - y0) // 3, max(1, int((hx1 - hx0) * 1.2)))
    return {
        "cobertura": round(cobertura, 3),
        "caja": [round(x0 / ancho, 3), round(y0 / alto, 3), round(x1 / ancho, 3), round(y1 / alto, 3)],
        "centro": [round(float(xs.mean()) / ancho, 3), round(float(ys.mean()) / alto, 3)],
        "cabeza": [round(hx0 / ancho, 3), round(y0 / alto, 3), round(hx1 / ancho, 3), round(hy1 / alto, 3)],
        "rejilla": rejilla,
        "fondo": fondo,
        "silueta": silueta_vec(sujeto),
    }


def main() -> None:
    pedido = json.loads(sys.stdin.read() or "{}")
    from rembg import new_session, remove

    sesion = new_session("isnet-general-use")
    salida = []
    for ruta in pedido.get("frames", []):
        try:
            salida.append(analizar(sesion, remove, ruta))
        except Exception as error:  # one unreadable frame must not lose the others
            salida.append({"error": str(error)})
    sys.stdout.write(json.dumps({"frames": salida}))


if __name__ == "__main__":
    main()
