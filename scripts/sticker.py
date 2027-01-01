"""Turns a picture into a sticker: the figure cut out, with a white border like the one scissors leave.

    python3 sticker.py <imagen> <salida.png> [--lado 900] [--borde 0.035] [--caja]

The background is removed unless the picture already has transparency. --caja keeps the picture whole on a piece of
paper, for logos made of letters and for screenshots. --lado is the largest side and --borde the width of the border as
a share of it. The shadow is not included: the video draws it.
"""
import argparse
import math
import zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

LADO_ENTRADA = 2600
DIRECCIONES = 40


def abrir(ruta):
    imagen = ImageOps.exif_transpose(Image.open(ruta))
    imagen.thumbnail((LADO_ENTRADA, LADO_ENTRADA), Image.LANCZOS)
    return imagen


def recortar(imagen):
    """The figure without background, trimmed to what is visible."""
    figura = imagen.convert("RGBA")
    if figura.getchannel("A").getextrema()[0] > 9:
        from rembg import new_session, remove

        figura = remove(figura.convert("RGB"), session=new_session("isnet-general-use"), post_process_mask=True)
    # The faint veil that the cut leaves around would widen the border.
    alfa = np.array(figura.getchannel("A"))
    alfa[alfa < 24] = 0
    if not alfa.any():
        raise SystemExit("No se encontró ninguna figura en la imagen.")
    figura.putalpha(Image.fromarray(alfa))
    return figura.crop(figura.getbbox())


def desplazar(mascara, dx, dy):
    """The mask moved, without wrapping around the edges."""
    alto, ancho = mascara.shape
    movida = np.zeros_like(mascara)
    movida[max(0, dy):alto + min(0, dy), max(0, dx):ancho + min(0, dx)] = mascara[max(0, -dy):alto - max(0, dy), max(0, -dx):ancho - max(0, dx)]
    return movida


def engordar(mascara, radio, azar=None):
    """Grows a mask by `radio` pixels. With `azar`, a bit more in some directions than in others, like cut by hand."""
    crecida = mascara.copy()
    giros = azar.uniform(0, 2 * math.pi, 2) if azar else None
    for paso in range(DIRECCIONES):
        angulo = 2 * math.pi * paso / DIRECCIONES
        largo = radio * (1 + 0.12 * math.sin(2 * angulo + giros[0]) + 0.08 * math.sin(5 * angulo + giros[1]) if azar else 1)
        # Every few pixels, so that thin parts such as whiskers do not leave gaps.
        for tramo in np.arange(largo, 0, -max(2, radio / 5)):
            crecida |= desplazar(mascara, round(tramo * math.cos(angulo)), round(tramo * math.sin(angulo)))
    return crecida


def borde_que_falta(figura):
    """Share of the border still to be added: a picture that already is a sticker has a white rim of its own."""
    visible = np.array(figura.getchannel("A")) > 100
    canto = visible & engordar(~np.pad(visible, 1), max(2, max(figura.size) * 0.025))[1:-1, 1:-1]
    if canto.sum() < 20:
        return 1.0
    color = np.array(figura.convert("RGB"))[canto].astype(int)
    blanco = (color.min(axis=1) > 217) & (np.ptp(color, axis=1) < 39)
    return float(np.interp(blanco.mean(), [0.12, 0.6], [1, 0.2]))


def montar(figura, papel):
    """The figure over white paper with the given shape, trimmed."""
    suave = Image.fromarray(papel.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(papel.shape[1] / 300)).point(lambda v: min(255, max(0, (v - 96) * 4)))
    hoja = Image.merge("RGBA", [Image.new("L", suave.size, 255)] * 3 + [suave])
    hoja.alpha_composite(figura)
    return hoja.crop(hoja.getbbox())


def pegatina(figura, borde, azar):
    ancho = max(8, round(max(figura.size) * borde))
    lienzo = ImageOps.expand(figura, 2 * ancho)
    return montar(lienzo, engordar(np.array(lienzo.getchannel("A")) > 100, ancho, azar))


def papel_rectangular(figura, borde, azar):
    margen = max(14, round(max(figura.size) * borde * 1.4))
    lienzo = ImageOps.expand(figura, 2 * margen)
    y, x = np.mgrid[:lienzo.height, :lienzo.width]
    # Each side of the paper goes a bit crooked and with a soft wave.
    onda = lambda eje: margen * (azar.uniform(0.85, 1.05) + 0.12 * np.sin(eje / margen * azar.uniform(0.25, 0.5) + azar.uniform(0, 6)))
    dentro = (x > onda(y)) & (x < lienzo.width - onda(y)) & (y > onda(x)) & (y < lienzo.height - onda(x))
    return montar(lienzo, dentro)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("entrada", type=Path)
    p.add_argument("salida", type=Path)
    p.add_argument("--lado", type=int, default=900)
    p.add_argument("--borde", type=float, default=0.035)
    p.add_argument("--caja", action="store_true")
    o = p.parse_args()
    figura = abrir(o.entrada).convert("RGBA") if o.caja else recortar(abrir(o.entrada))
    figura.thumbnail((o.lado, o.lado), Image.LANCZOS)
    # The same picture always gets the same cut.
    azar = np.random.default_rng(zlib.crc32(o.entrada.stem.encode()))
    hecha = papel_rectangular(figura, o.borde, azar) if o.caja else pegatina(figura, o.borde * borde_que_falta(figura), azar)
    o.salida.parent.mkdir(parents=True, exist_ok=True)
    hecha.save(o.salida, optimize=True)
    print(f"{o.salida} ({hecha.width}×{hecha.height})")


if __name__ == "__main__":
    main()
