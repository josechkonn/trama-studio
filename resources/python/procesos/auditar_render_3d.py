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
    corners = [rgb(2, 2), rgb(width - 3, 2), rgb(2, height - 3), rgb(width - 3, height - 3)]
    background = tuple(sorted(c[i] for c in corners)[len(corners)//2] for i in range(3))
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
    issues = []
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
            "passed": not issues, "issues": issues}


def main():
    paths = [Path(p) for p in sys.argv[1:]]
    results = [audit(p) for p in paths]
    print(json.dumps({"passed": all(r["passed"] for r in results), "frames": results}, ensure_ascii=False))


if __name__ == "__main__":
    main()
