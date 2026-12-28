# Comprobación del LOOK (la parte medible de «la misma calidad»): mide en fotos o en el video lo que la skill midió en
# la referencia (referencias/informes/*.md) y lo compara con los rangos de sus 38 cuadros de referencia y del corto del
# puente. Sirve sobre todo para escenarios y personajes NUEVOS: un mundo inventado que se sale de estos rangos se ve
# «barato» al lado de la referencia aunque compile.
#
# Uso: python comprobar-look.py <foto.jpg ...>                      (fotos de fotos.mjs)
#      python comprobar-look.py <video.mp4> [tomas.json]            (un cuadro por toma, o uno por segundo)
#
# Medidas (en píxeles sin tinta salvo «tinta»):
#   luma      media 0,28–0,64 (puente de día ~0,53; la referencia 0,26–0,68)    → muy claro = lavado, pastel
#   p5        el 5 % más oscuro ≥ 0,06 (sin negros aplastados; skill ~0,23)
#   sat       saturación media 0,32–0,68 (la referencia 0,32–0,66; skill 0,38–0,65)
#   c90       croma CIELAB p90 ≥ 30 (skill ~55): colores «dirigidos», no apagados
#   tinta     LÍNEAS de tinta (oscuro fino junto a claro) 2–14 % de la imagen a 540 px (la referencia 2,6–10 %, mediana 5):
#             pocas líneas = sin siluetas ni relieve (todo pintado plano)
#   vacío     parte del cuadro sin ningún detalle (cielo, suelo o pared lisos) ≤ 55 %; el puente: mediana 29 %,
#             máximo 50 %. Más de 65 % es ✘: falta decorado (HISTORIA.md, «Escenas ricas»)
#   limón     amarillo limón iluminado ≤ 2 % (la skill: «nunca limón»)
#   lavanda   lavanda clara ≤ 2 % (la skill: «nunca caras lavanda iluminadas»)
# Sale con código 1 si hay ✘ (limón, lavanda o una toma lejos de todo rango); los ⚠ se miran y se arreglan.
import json, os, subprocess, sys
import shutil
import numpy as np
from PIL import Image

# p5–p95 de los 38 cuadros de referencia (luma 0,26–0,68, sat 0,32–0,66, c90 25–79, líneas de tinta 2,6–10 %, medidas a 540 px) y el puente
RANGOS = {"luma": (0.28, 0.64), "p5": (0.06, 1.0), "sat": (0.32, 0.68), "c90": (30.0, 999.0), "tinta": (0.02, 0.14), "vacio": (0.0, 0.55)}
VACIO_MAL = 0.65
CONSEJO = {
    "luma": ("muy oscuro: sube la luz o aclara albedos", "muy claro, se ve lavado: albedos más profundos (la skill: ladrillo, ocre, terracota apagados), más cielo saturado, menos blanco plano"),
    "p5": ("negros aplastados: levanta las sombras (lift de lights.ts) o aclara lo más oscuro", ""),
    "sat": ("apagado: colores más dirigidos (cielo #3e7fd2→#b8d0ec, verdes y ocres con croma), menos gris y blanco", "sobresaturado: baja el croma de los albedos"),
    "c90": ("sin colores fuertes: algún acento con croma (ropa, tejados, toldos)", ""),
    "tinta": ("casi sin tinta: la tinta del mundo dibuja siluetas, saltos de profundidad y pliegues; da relieve a la geometría (columnas, cornisas, marcos, objetos sueltos) en vez de pintarlo plano",
              "demasiada tinta: geometría demasiado fragmentada o personajes demasiado lejos"),
    "vacio": ("", "escena pobre: llena fondo, plano medio y primer plano con decorado.ts, viste a los personajes con vestuario.ts o cierra el encuadre"),
}


def lab(rgb):
    c = rgb / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.95047, 1, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return 116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])


def vacio(y):
    """fracción de casillas de 27 px sin bordes: lo que el ojo ve como «no hay nada»"""
    from scipy import ndimage
    g = np.hypot(ndimage.gaussian_filter(y, 1.2, order=(0, 1)), ndimage.gaussian_filter(y, 1.2, order=(1, 0))) > 0.02
    h, w = y.shape[0] // 27, y.shape[1] // 27
    return float((g[:h * 27, :w * 27].reshape(h, 27, w, 27).mean((1, 3)) < 0.03).mean())


def medir(im):
    im = im.astype(np.float64)
    y = (im @ [0.2126, 0.7152, 0.0722]) / 255
    ink = y < 0.08
    nin = ~ink
    mx, mn = im.max(-1) / 255, im.min(-1) / 255
    sat = np.where(mx > 0.06, (mx - mn) / np.maximum(mx, 1e-6), 0)
    L, a, b = lab(im)
    C = np.hypot(a, b)
    h = np.degrees(np.arctan2(b, a)) % 360
    # tinta = LÍNEAS: píxeles oscuros mucho más oscuros que lo que tienen a 3 px (no las superficies oscuras grandes)
    from scipy import ndimage
    claro = ndimage.maximum_filter(y, size=9)
    linea = (y < 0.32) & (claro - y > 0.3)
    return {"luma": float(y[nin].mean()), "p5": float(np.percentile(y[nin], 5)), "sat": float(sat[nin].mean()),
            "c90": float(np.percentile(C[nin], 90)), "tinta": float(linea.mean()),
            "vacio": vacio(y),
            "limon": float(((h > 85) & (h < 105) & (C > 55) & (L > 80)).mean()),
            "lavanda": float(((h > 280) & (h < 320) & (C > 18) & (L > 65)).mean())}


def abrir(p):
    im = Image.open(p).convert("RGB")
    # siempre a la resolución de los cuadros de referencia (540×960): las líneas de tinta dependen del tamaño
    return np.asarray(im.resize((540, 960) if im.height > im.width else (960, 540), Image.LANCZOS))


def cuadros_video(vid, tomas):
    ff = os.environ.get("TRAMA_FFMPEG_BIN") or shutil.which("ffmpeg") or "ffmpeg"
    fp = os.environ.get("TRAMA_FFPROBE_BIN") or shutil.which("ffprobe") or "ffprobe"
    info = json.loads(subprocess.run([fp, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", vid], capture_output=True, text=True).stdout)
    w, h = info["streams"][0]["width"], info["streams"][0]["height"]
    W, H = (540, 960) if h > w else (960, 540)
    dur = float(info["format"]["duration"])
    if tomas:
        momentos = [(f"toma {s['id']}", ((s["a"] + s["b"]) / 2) / 30) for s in tomas["shots"]]
    else:
        momentos = [(f"{t:.0f} s", t + 0.5) for t in range(int(dur))]
    out = []
    for nombre, t in momentos:
        raw = subprocess.run([ff, "-v", "error", "-ss", f"{min(t, dur - 0.05):.3f}", "-i", vid, "-frames:v", "1", "-vf", f"scale={W}:{H}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
        if len(raw) == W * H * 3:
            out.append((nombre, np.frombuffer(raw, np.uint8).reshape(H, W, 3)))
    return out


def main():
    args = sys.argv[1:]
    if not args:
        print("Uso: python comprobar-look.py <foto.jpg ...> | <video.mp4> [tomas.json]"); sys.exit(2)
    if args[0].lower().endswith((".mp4", ".mov", ".m4v")):
        tomas = json.load(open(args[1], encoding="utf-8")) if len(args) > 1 and os.path.exists(args[1]) else None
        muestras = cuadros_video(args[0], tomas)
    else:
        muestras = [(os.path.basename(p), abrir(p)) for p in args]
    mal, aviso, filas = [], [], []
    for nombre, im in muestras:
        if im.std() < 4: continue  # un flash blanco o un fundido a negro, no una escena
        m = medir(im)
        filas.append((nombre, m))
        fuera = 0
        for k, (lo, hi) in RANGOS.items():
            if m[k] < lo:
                aviso.append(f"{nombre}: {k} {m[k]:.3f} < {lo} → {CONSEJO[k][0]}"); fuera += 1
            elif m[k] > hi:
                aviso.append(f"{nombre}: {k} {m[k]:.3f} > {hi} → {CONSEJO[k][1]}"); fuera += 1
        if m["limon"] > 0.02: mal.append(f"{nombre}: {m['limon'] * 100:.1f} % de amarillo limón iluminado (la skill: nunca limón; ocre o mostaza apagados)")
        if m["lavanda"] > 0.02: mal.append(f"{nombre}: {m['lavanda'] * 100:.1f} % de lavanda clara (la skill: nunca caras ni muros lavanda iluminados)")
        if m["vacio"] > VACIO_MAL: mal.append(f"{nombre}: el {m['vacio'] * 100:.0f} % del cuadro no tiene ningún detalle (la referencia, 29 %; tope 65 %): {CONSEJO['vacio'][1]}")
        if fuera >= 3: mal.append(f"{nombre}: se sale de {fuera} rangos a la vez: no tiene el look de la skill")
    print("LOOK  (luma / p5 / sat / c90 / tinta % / vacío %)   rangos: luma 0,28–0,64 · p5 ≥ 0,06 · sat 0,32–0,68 · c90 ≥ 30 · tinta 2–14 % · vacío ≤ 55 %")
    for nombre, m in filas:
        print(f"  {nombre:>14}: {m['luma']:.3f} / {m['p5']:.3f} / {m['sat']:.3f} / {m['c90']:.1f} / {m['tinta'] * 100:.1f} % / {m['vacio'] * 100:.0f} %")
    if filas:
        med = {k: float(np.median([m[k] for _, m in filas])) for k in RANGOS}
        print(f"  {'mediana':>14}: {med['luma']:.3f} / {med['p5']:.3f} / {med['sat']:.3f} / {med['c90']:.1f} / {med['tinta'] * 100:.1f} % / {med['vacio'] * 100:.0f} %")
    for x in mal: print(f"✘ {x}")
    for x in aviso: print(f"⚠ {x}")
    if not mal and not aviso: print("✔ Dentro del look de la skill.")
    sys.exit(1 if mal else 0)


if __name__ == "__main__":
    main()
