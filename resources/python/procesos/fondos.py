"""Comprobación de fondos para TRAMA Studio (sin dependencias: solo Python).

Para cada escena recibe varios renders del mismo cuadro, hechos por el motor con `auditoria.modo`:
  escena      fondo + objeto 3D (sin textos ni personaje)
  solo_fondo  solo el fondo
  solo_fondo2 solo el fondo, 1 s después (para medir su movimiento)
  blanco      el objeto 3D sobre blanco liso      ┐ juntos dan la máscara exacta del objeto:
  negro       el objeto 3D sobre negro liso       ┘ donde ambos coinciden hay objeto opaco
y comprueba, con números:
  1. CONTRASTE  el objeto se despega del fondo (ΔE y ΔL entre el borde interior del objeto y el fondo que lo rodea,
                y por sectores del contorno: que no se funda en buena parte de su silueta).
  2. RUIDO      el fondo detrás del objeto no está más cargado de detalle que el propio objeto.
  3. TEXTO      la franja de los subtítulos no es un fondo cargado (bordes/varianza) que impida leerlos.
  4. LUMINANCIA el fondo es tan claro u oscuro como se declaró (de eso depende el color de los textos).
  5. MOVIMIENTO el fondo se mueve si debe moverse, pero no tanto que robe la atención.
Uso: python3 fondos.py especificacion.json   →  imprime JSON {passed, scenes:[{scene, passed, issues, warnings, metricas}]}
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from auditar_render_3d import png_rgb  # noqa: E402

# Umbrales (calibrados con los 23 fondos de respaldo del kit y objetos de prueba claros/oscuros).
DE_MIN = 14.0            # ΔE76 mínimo entre el borde del objeto y el fondo que lo rodea…
DL_ACOMPANA = 5.0        # …acompañado de al menos esta diferencia de luminosidad (solo el tono no basta en pantalla)
DL_MIN = 10.0            # o una diferencia de luminosidad L* suficiente por sí sola
SECTORES = 16            # el contorno se divide en sectores alrededor del centro del objeto
SECTOR_DE_BAJO = 7.0     # un sector «se funde» si su ΔE es menor que esto…
FUNDIDO_MAX = 0.45       # …y no se tolera que se funda más de esta fracción del contorno
RUIDO_FONDO_MAX = 22.0   # gradiente medio (0-255) del fondo alrededor del objeto
RUIDO_RELATIVO = 1.35    # el fondo no puede tener más de 1,35× el detalle del objeto
TEXTO_RUIDO_MAX = 20.0   # gradiente medio en la franja de subtítulos
TEXTO_VARIANZA_MAX = 52.0
CLARO_MIN_L = 55.0       # L* medio mínimo de un fondo declarado claro
OSCURO_MAX_L = 48.0      # L* medio máximo de un fondo declarado oscuro
MOV_MIN = 0.12           # diferencia media de luma en 1 s por debajo de la cual el fondo está quieto
MOV_MAX = 9.0            # por encima, el fondo compite con el objeto
COBERTURA_MIN = 0.004    # menos del 0,4 % del cuadro: no hay objeto visible que medir

COLS = 192


def grid(path: str):
    """Rejilla RGB de COLS columnas. Cada celda promedia 3×3 puntos repartidos por ella, para que las líneas finas
    (redes, rejillas, trazos) cuenten en el ruido aunque midan 1 px."""
    w, h, bpp, px = png_rgb(Path(path))
    rows = max(1, round(COLS * h / w))
    cw, ch = w / COLS, h / rows
    out = []
    for gy in range(rows):
        ys = [min(h - 1, int((gy + f) * ch)) for f in (1 / 6, .5, 5 / 6)]
        fila = []
        for gx in range(COLS):
            xs = [min(w - 1, int((gx + f) * cw)) for f in (1 / 6, .5, 5 / 6)]
            r = g = b = 0
            for y in ys:
                base = y * w
                for x in xs:
                    i = (base + x) * bpp
                    r += px[i]; g += px[i + 1]; b += px[i + 2]
            fila.append((r / 9, g / 9, b / 9))
        out.append(fila)
    return out, w, h


def _lin(c):
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lab(rgb):
    r, g, b = (_lin(v) for v in rgb)
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116  # noqa: E731
    fx, fy, fz = f(x), f(y), f(z)
    return (116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz))


def luma(rgb):
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]


def mascara(blanco, negro):
    """Objeto opaco = donde el render sobre blanco y sobre negro coinciden."""
    m = []
    for fb, fn in zip(blanco, negro):
        m.append([max(abs(a[0] - b[0]), abs(a[1] - b[1]), abs(a[2] - b[2])) < 60 for a, b in zip(fb, fn)])
    return m


def dilatar(m, r):
    h, w = len(m), len(m[0])
    # separable: primero filas, luego columnas
    tmp = [[any(m[y][max(0, x - r):x + r + 1]) for x in range(w)] for y in range(h)]
    return [[any(tmp[yy][x] for yy in range(max(0, y - r), min(h, y + r + 1))) for x in range(w)] for y in range(h)]


def erosionar(m, r):
    inv = [[not v for v in fila] for fila in m]
    d = dilatar(inv, r)
    return [[not v for v in fila] for fila in d]


def gradiente(g):
    """Magnitud de gradiente de luma (diferencias centrales) por celda."""
    h, w = len(g), len(g[0])
    L = [[luma(p) for p in fila] for fila in g]
    out = [[0.0] * w for _ in range(h)]
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            gx = L[y][x + 1] - L[y][x - 1]
            gy = L[y + 1][x] - L[y - 1][x]
            out[y][x] = math.hypot(gx, gy) / 2
    return out


def media(vals):
    vals = list(vals)
    return sum(vals) / len(vals) if vals else 0.0


def mediana(vals):
    vals = sorted(vals)
    return vals[len(vals) // 2] if vals else 0.0


def comparar_movimiento(a, b):
    return media(abs(luma(p) - luma(q)) for fa, fb in zip(a, b) for p, q in zip(fa, fb))


def franja_texto(h_grid, w_grid, vertical, alto_px, ancho_px):
    """Celdas de la zona de subtítulos (misma geometría que la plantilla)."""
    sy = h_grid / alto_px
    if vertical:
        y0, y1 = 220, 470          # top: 320 ± bloque
    else:
        y0, y1 = alto_px - 85 - 150, alto_px - 85
    x0, x1 = int(w_grid * .15), int(w_grid * .85)
    return [(y, x) for y in range(max(0, int(y0 * sy)), min(h_grid, int(y1 * sy))) for x in range(x0, x1)]


def analizar_escena(e: dict) -> dict:
    issues, warnings, met = [], [], {}
    sf, w, h = grid(e["solo_fondo"])
    H, W = len(sf), len(sf[0])
    vertical = h > w
    Lfondo = [lab(p)[0] for fila in sf for p in fila]
    met["L_fondo"] = round(media(Lfondo), 1)

    # 4. luminancia declarada
    claro = e.get("claro")
    if claro is True and met["L_fondo"] < CLARO_MIN_L:
        issues.append(f"el fondo se declaró claro pero es oscuro (L*={met['L_fondo']}): los textos saldrían oscuros sobre oscuro; declara luminancia «oscuro» o aclara el fondo")
    if claro is False and met["L_fondo"] > OSCURO_MAX_L:
        issues.append(f"el fondo se declaró oscuro pero es claro (L*={met['L_fondo']}): los textos saldrían claros sobre claro; declara luminancia «claro» u oscurece el fondo")

    # 3. franja de subtítulos
    gf = gradiente(sf)
    celdas = franja_texto(H, W, vertical, h, w)
    if celdas:
        ruido_txt = media(gf[y][x] for y, x in celdas)
        lums = [luma(sf[y][x]) for y, x in celdas]
        m = media(lums)
        var = math.sqrt(media((v - m) ** 2 for v in lums))
        met["texto_ruido"], met["texto_varianza"] = round(ruido_txt, 1), round(var, 1)
        if ruido_txt > TEXTO_RUIDO_MAX or var > TEXTO_VARIANZA_MAX:
            issues.append(f"la franja de los subtítulos tiene un fondo muy cargado (detalle {ruido_txt:.1f}, varianza {var:.1f}): despeja o suaviza esa zona para que se lean")
        elif ruido_txt > TEXTO_RUIDO_MAX * .7:
            warnings.append(f"la franja de subtítulos está algo cargada (detalle {ruido_txt:.1f})")

    # 5. movimiento
    if e.get("solo_fondo2"):
        sf2, _, _ = grid(e["solo_fondo2"])
        mov = comparar_movimiento(sf, sf2)
        met["movimiento"] = round(mov, 2)
        pedido = float(e.get("movimiento", .5))
        if pedido >= .2 and mov < MOV_MIN:
            warnings.append(f"el fondo está quieto (cambio {mov:.2f} en 1 s) aunque se pidió movimiento {pedido}: dale vida (deriva, partículas, luz)")
        if mov > MOV_MAX:
            issues.append(f"el fondo se mueve demasiado (cambio {mov:.1f} en 1 s): compite con el objeto; frena su movimiento")

    # 1-2. contraste y ruido alrededor del objeto
    if e.get("blanco") and e.get("negro") and e.get("escena"):
        bl, _, _ = grid(e["blanco"])
        ng, _, _ = grid(e["negro"])
        es, _, _ = grid(e["escena"])
        m = mascara(bl, ng)
        cobertura = media(v for fila in m for v in fila)
        met["cobertura_objeto"] = round(cobertura, 4)
        if cobertura < COBERTURA_MIN:
            warnings.append("no se ve el objeto 3D en el cuadro auditado: no se pudo medir el contraste")
        else:
            r = max(2, W // 80)
            dil = dilatar(m, r)
            ero = erosionar(m, max(1, r // 2))
            anillo_in = [(y, x) for y in range(H) for x in range(W) if m[y][x] and not ero[y][x]]
            anillo_out = [(y, x) for y in range(H) for x in range(W) if dil[y][x] and not m[y][x]]
            if anillo_in and anillo_out:
                lab_in = [lab(es[y][x]) for y, x in anillo_in]
                lab_out = [lab(es[y][x]) for y, x in anillo_out]
                mi = [media(c[k] for c in lab_in) for k in range(3)]
                mo = [media(c[k] for c in lab_out) for k in range(3)]
                de = math.dist(mi, mo)
                dl = abs(mediana(c[0] for c in lab_in) - mediana(c[0] for c in lab_out))
                met["contraste_dE"], met["contraste_dL"] = round(de, 1), round(dl, 1)
                # por sectores
                cy = media(y for y, _ in anillo_in)
                cx = media(x for _, x in anillo_in)
                sect = lambda y, x: int(((math.atan2(y - cy, x - cx) + math.pi) / (2 * math.pi)) * SECTORES) % SECTORES  # noqa: E731
                acc_in = [[] for _ in range(SECTORES)]
                acc_out = [[] for _ in range(SECTORES)]
                for (y, x), c in zip(anillo_in, lab_in):
                    acc_in[sect(y, x)].append(c)
                for (y, x), c in zip(anillo_out, lab_out):
                    acc_out[sect(y, x)].append(c)
                validos = fundidos = 0
                for a, b in zip(acc_in, acc_out):
                    if len(a) < 3 or len(b) < 3:
                        continue
                    validos += 1
                    if math.dist([media(c[k] for c in a) for k in range(3)], [media(c[k] for c in b) for k in range(3)]) < SECTOR_DE_BAJO:
                        fundidos += 1
                frac = fundidos / validos if validos else 0
                met["contorno_fundido"] = round(frac, 2)
                if not ((de >= DE_MIN and dl >= DL_ACOMPANA) or dl >= DL_MIN):
                    issues.append(f"el objeto 3D se confunde con el fondo (ΔE {de:.1f}, ΔL {dl:.1f}): cambia el color/luminosidad del fondo detrás del objeto o añade un halo/contraluz")
                elif frac > FUNDIDO_MAX:
                    issues.append(f"el objeto se funde con el fondo en el {frac * 100:.0f} % de su contorno: separa esa zona (halo, viñeta, otro tono)")
                elif frac > FUNDIDO_MAX * .6:
                    warnings.append(f"el contorno se funde con el fondo en el {frac * 100:.0f} %")

            # ruido del fondo alrededor del objeto vs detalle del objeto
            zona = dilatar(m, r * 4)
            alrededor = [gf[y][x] for y in range(H) for x in range(W) if zona[y][x] and not m[y][x]]
            ge = gradiente(bl)
            interior = [ge[y][x] for y in range(H) for x in range(W) if ero[y][x]]
            rf, ro = media(alrededor), media(interior)
            met["ruido_fondo"], met["detalle_objeto"] = round(rf, 1), round(ro, 1)
            if rf > RUIDO_FONDO_MAX:
                issues.append(f"el fondo detrás del objeto está muy cargado (detalle {rf:.1f}): simplifica o desenfoca esa zona")
            elif ro > 0 and rf > ro * RUIDO_RELATIVO and rf > 6:
                warnings.append(f"el fondo alrededor del objeto tiene más detalle ({rf:.1f}) que el propio objeto ({ro:.1f})")

    return {"scene": e.get("scene"), "passed": not issues, "issues": issues, "warnings": warnings, "metricas": met}


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    escenas = spec["scenes"] if isinstance(spec, dict) else spec
    res = []
    for e in escenas:
        try:
            res.append(analizar_escena(e))
        except Exception as error:  # una escena rota no tumba las demás
            res.append({"scene": e.get("scene"), "passed": False, "issues": [f"no se pudo analizar: {error}"], "warnings": [], "metricas": {}})
    print(json.dumps({"passed": all(r["passed"] for r in res), "scenes": res}, ensure_ascii=False))


if __name__ == "__main__":
    main()
