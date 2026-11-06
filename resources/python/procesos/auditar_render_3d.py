#!/usr/bin/env python3
"""Mide si un fotograma 3D renderizado contiene un objeto visible y no cortado.

No intenta reconocer qué objeto es. Esa decisión se delega a la IA de visión,
que recibe después los mismos fotogramas como referencia visual.
"""
from __future__ import annotations

import json
import subprocess
import sys
import zlib
from pathlib import Path


def png_rgb(path: Path):
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"No es PNG: {path}")
    pos = 8
    chunks = []
    width = height = depth = colour = interlace = None
    while pos < len(data):
        size = int.from_bytes(data[pos:pos + 4], "big")
        kind = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + size]
        pos += size + 12
        if kind == b"IHDR":
            width, height, depth, colour, _, _, interlace = __import__("struct").unpack(">IIBBBBB", chunk)
        elif kind == b"IDAT":
            chunks.append(chunk)
        elif kind == b"IEND":
            break
    if depth != 8 or interlace != 0 or colour not in (2, 6):
        raise ValueError(f"Formato PNG no compatible (depth={depth}, color={colour}, interlace={interlace})")
    bpp = 3 if colour == 2 else 4
    raw = zlib.decompress(b"".join(chunks))
    stride = width * bpp
    rows = bytearray(height * stride)
    source = 0
    for y in range(height):
        filt = raw[source]
        source += 1
        row_start = y * stride
        for x in range(stride):
            value = raw[source + x]
            left = rows[row_start + x - bpp] if x >= bpp else 0
            up = rows[row_start - stride + x] if y else 0
            upper_left = rows[row_start - stride + x - bpp] if y and x >= bpp else 0
            if filt == 1:
                value = (value + left) & 255
            elif filt == 2:
                value = (value + up) & 255
            elif filt == 3:
                value = (value + ((left + up) >> 1)) & 255
            elif filt == 4:
                p = left + up - upper_left
                pa, pb, pc = abs(p-left), abs(p-up), abs(p-upper_left)
                predictor = left if pa <= pb and pa <= pc else up if pb <= pc else upper_left
                value = (value + predictor) & 255
            elif filt != 0:
                raise ValueError(f"Filtro PNG desconocido: {filt}")
            rows[row_start + x] = value
        source += stride
    return width, height, bpp, rows


def audit(path: Path):
    width, height, bpp, pixels = png_rgb(path)
    def rgb(x, y):
        i = (y * width + x) * bpp
        return pixels[i:i + 3]
    # El fondo se estima con la franja superior (las esquinas inferiores pueden estar
    # tapadas por un piso, que es justo lo que queremos detectar aparte).
    top = [rgb(int(width * f), 2) for f in (0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99)]
    top += [rgb(2, int(height * f)) for f in (0.1, 0.3)] + [rgb(width - 3, int(height * f)) for f in (0.1, 0.3)]
    background = tuple(sorted(c[i] for c in top)[len(top)//2] for i in range(3))
    step = max(1, min(width, height) // 180)
    count = foreground = edge = 0
    min_x, min_y, max_x, max_y = width, height, -1, -1
    channel_values = [0, 0, 0]
    for y in range(0, height, step):
        for x in range(0, width, step):
            c = rgb(x, y)
            for i in range(3):
                channel_values[i] += c[i]
            count += 1
            if sum((c[i] - background[i]) ** 2 for i in range(3)) > 42 ** 2:
                foreground += 1
                min_x, min_y = min(min_x, x), min(min_y, y)
                max_x, max_y = max(max_x, x), max(max_y, y)
                if x < width * .025 or x > width * .975 or y < height * .025 or y > height * .975:
                    edge += 1
    occupancy = foreground / max(1, count)
    bbox = [min_x / width, min_y / height, max_x / width, max_y / height] if max_x >= 0 else None
    edge_ratio = edge / max(1, foreground)
    mean = [v / max(1, count) for v in channel_values]
    variance = 0.0
    for y in range(0, height, step * 2):
        for x in range(0, width, step * 2):
            c = rgb(x, y)
            variance += sum((c[i] - mean[i]) ** 2 for i in range(3)) / 3
    variance = (variance / max(1, ((height + step*2 - 1)//(step*2)) * ((width + step*2 - 1)//(step*2)))) ** .5
    # Piso oscuro: franja inferior ancha, casi negra y uniforme, sobre un fondo más claro.
    def luma(c):
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    bg_luma = luma(background)
    band_rows = [y for y in range(int(height * .78), height - 2, step)]
    dark_rows = 0
    for y in band_rows:
        dark = sum(1 for x in range(0, width, step * 2) if luma(rgb(x, y)) < 45)
        if dark / max(1, len(range(0, width, step * 2))) > .7:
            dark_rows += 1
    dark_floor_ratio = dark_rows / max(1, len(band_rows))
    # Horizonte: una frontera horizontal que cruza todo el ancho (borde de un plano de piso).
    horizon = False
    for y in range(int(height * .35), int(height * .95), step):
        above = [luma(rgb(x, max(0, y - step))) for x in range(0, width, step * 4)]
        below = [luma(rgb(x, min(height - 1, y + step))) for x in range(0, width, step * 4)]
        jumps = sum(1 for a, b in zip(above, below) if abs(a - b) > 40)
        if jumps / max(1, len(above)) > .85:
            horizon = True
            break
    # Detalle: densidad de bordes dentro de la caja del objeto (un objeto de una sola forma lisa da muy poco).
    detail = 0.0
    if max_x >= 0:
        edges = samples = 0
        for y in range(min_y, max_y - step, step):
            for x in range(min_x, max_x - step, step):
                a, b, c = luma(rgb(x, y)), luma(rgb(x + step, y)), luma(rgb(x, y + step))
                samples += 1
                if abs(a - b) > 18 or abs(a - c) > 18:
                    edges += 1
        detail = edges / max(1, samples)
    issues = []
    if dark_floor_ratio > .5 and bg_luma > 70:
        issues.append("piso oscuro/negro en la parte inferior: elimina cualquier plano de suelo")
    if horizon:
        issues.append("línea de horizonte recta de lado a lado: probablemente un plano de piso visible")
    warnings = []
    if max_x >= 0 and detail < .05:
        warnings.append("objeto con poco detalle interno (superficies lisas, sin piezas, relieves ni textura)")
    if occupancy < .012:
        issues.append("objeto casi invisible o render vacío")
    if occupancy > .88:
        issues.append("objeto o fondo ocupa casi todo el cuadro")
    if edge_ratio > .12:
        issues.append("posible recorte contra el borde")
    if variance < 5:
        issues.append("imagen casi plana, sin contraste o geometría visible")
    return {"image": str(path), "width": width, "height": height,
            "foregroundRatio": round(occupancy, 4), "foregroundBounds": bbox,
            "edgeRatio": round(edge_ratio, 4), "contrastStdDev": round(variance, 2),
            "darkFloorRatio": round(dark_floor_ratio, 3), "horizonLine": horizon, "detailDensity": round(detail, 4),
            "passed": not issues, "issues": issues, "warnings": warnings}


def main():
    paths = [Path(p) for p in sys.argv[1:]]
    results = [audit(p) for p in paths]
    print(json.dumps({"passed": all(r["passed"] for r in results), "frames": results}, ensure_ascii=False))


if __name__ == "__main__":
    main()
