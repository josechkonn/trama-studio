# QA cuadro a cuadro del corto renderizado (el short_qa.py de la skill claude-animated-shorts, en vertical u horizontal):
# especificaciones, sonoridad, luma / saturación / movimiento por cuadro, cuadros negros, blancos, congelados y saltos
# («pops») sin planear (ignora el flash y los fundidos planeados), color por toma y hojas de 2 s (60 cuadros) con el
# número de cuadro para revisar.
# Uso: python comprobar-video.py <video.mp4> <carpeta-salida> [tomas.json] [--lufs -15] [--pico -1]
#   tomas.json: lo escribe comprobar-historia.mjs --tomas ({"shots": [...], "xfade": [...], "flash": [a, b], "planned": [...]})
# Sale con código 1 si hay algo que arreglar (✘); los ⚠ se miran.
import json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw

args = [a for a in sys.argv[1:]]
def opcion(nombre, defecto):
    if nombre in args:
        i = args.index(nombre); v = float(args[i + 1]); del args[i:i + 2]; return v
    return defecto
LUFS_OBJ, PICO_MAX = opcion("--lufs", -15.0), opcion("--pico", -1.0)
if len(args) < 2:
    print(__doc__ or "Uso: python comprobar-video.py <video.mp4> <carpeta> [tomas.json]"); sys.exit(2)
vid, out = args[0], args[1]
meta = json.load(open(args[2], encoding="utf-8")) if len(args) > 2 and os.path.exists(args[2]) else {}
shots = meta.get("shots", [])
planned = set()
for a, b in meta.get("xfade", []) + meta.get("planned", []) + ([meta["flash"]] if meta.get("flash") else []):
    planned.update(range(a - 1, b + 1))
for s in shots:
    planned.update((s["a"] - 1, s["a"]))
os.makedirs(out, exist_ok=True)
FFMPEG = "/opt/homebrew/bin/ffmpeg" if os.path.exists("/opt/homebrew/bin/ffmpeg") else "ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe" if os.path.exists("/opt/homebrew/bin/ffprobe") else "ffprobe"
run = lambda *a: subprocess.run(a, capture_output=True, text=True)
R, MAL, AVISO = [], [], []

pr = json.loads(run(FFPROBE, "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,sample_rate,channels:format=duration", "-of", "json", vid).stdout)
v = next(s for s in pr["streams"] if s["codec_type"] == "video")
au = [s for s in pr["streams"] if s["codec_type"] == "audio"]
vertical = int(v["height"]) > int(v["width"])
R.append(f"ESPECIFICACIONES {v['width']}x{v['height']} {v['r_frame_rate']} fps, {v.get('nb_frames')} cuadros, {float(pr['format']['duration']):.3f} s; audio: "
         + (", ".join(f"{s['codec_name']} {s['sample_rate']} Hz {s['channels']}ch" for s in au) if au else "NINGUNO"))
if v["r_frame_rate"] not in ("30/1", "30000/1000"):
    MAL.append(f"El video va a {v['r_frame_rate']} fps (la skill: 30).")
if not au:
    MAL.append("El video no tiene audio.")
else:
    e = run(FFMPEG, "-i", vid, "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-").stderr
    tail = e[e.rfind("Summary:"):]
    I = [l.strip() for l in tail.splitlines() if l.strip().startswith(("I:", "LRA:", "Peak:"))]
    R.append("SONORIDAD " + " | ".join(I))
    try:
        lufs = float(next(l for l in I if l.startswith("I:")).split()[1])
        pico = float(next(l for l in I if l.startswith("Peak:")).split()[1])
        if abs(lufs - LUFS_OBJ) > 1.0: MAL.append(f"Sonoridad {lufs} LUFS (objetivo {LUFS_OBJ} ± 1).")
        if pico > PICO_MAX + 0.05: MAL.append(f"Pico real {pico} dBTP (máximo {PICO_MAX}).")
    except StopIteration:
        AVISO.append("No pude leer la sonoridad.")
    e = run(FFMPEG, "-i", vid, "-map", "0:a:0", "-af", "silencedetect=n=-45dB:d=0.3", "-f", "null", "-").stderr
    sil = [l.split("] ")[-1] for l in e.splitlines() if "silence_" in l]
    R.append("SILENCIOS " + ("; ".join(sil) or "ninguno"))
    if any("silence_start: 0" in l for l in sil[:1]):
        AVISO.append("El audio empieza en silencio (la referencia arranca la voz en el cuadro 1–4).")

W, H = (180, 320) if vertical else (320, 180)
raw = subprocess.run([FFMPEG, "-v", "error", "-i", vid, "-vf", f"scale={W}:{H}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
F = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
n = len(F)
f32 = F.astype(np.float32) / 255
luma = (f32 @ np.array([0.2126, 0.7152, 0.0722], np.float32))
mx, mn = f32.max(-1), f32.min(-1)
sat = np.where(mx > 0.06, (mx - mn) / np.maximum(mx, 1e-6), 0)
L = luma.reshape(n, -1)
stats = {"mean": L.mean(1), "std": L.std(1), "p2": np.percentile(L, 2, 1), "p98": np.percentile(L, 98, 1), "sat": sat.reshape(n, -1).mean(1)}
diff = np.abs(np.diff(F.astype(np.int16), axis=0)).mean(axis=(1, 2, 3))
med = np.array([np.median(diff[max(0, i - 8):i + 9]) for i in range(len(diff))])
pops = [i + 1 for i in range(len(diff)) if diff[i] > 3 * med[i] + 1.0 and (i + 1) not in planned]
black = [i for i in range(n) if stats["mean"][i] < 0.04]
white = [i for i in range(n) if stats["mean"][i] > 0.93 and i not in planned]
frozen, run_start = [], None
for i in range(len(diff)):
    if diff[i] < 0.02:
        run_start = i if run_start is None else run_start
    else:
        if run_start is not None and i - run_start >= 12: frozen.append((run_start, i))
        run_start = None
if run_start is not None and len(diff) - run_start >= 12: frozen.append((run_start, len(diff)))
R.append(f"CUADROS {n}; negros {black[:20]}; blancos sin planear {white[:20]}; congelados ≥12 cuadros {frozen[:20]}")
R.append(f"SALTOS (picos de diferencia > 3x la mediana local, sin planear): {pops[:40]}")
held = (diff < 0.3)
R.append(f"MOVIMIENTO diferencia media {diff.mean():.2f}; cuadros con diferencia < 0,3 (quietos): {int(held.sum())} ({held.mean() * 100:.0f} %)")
if black: MAL.append(f"{len(black)} cuadros negros (p. ej. {black[:6]}).")
if white: MAL.append(f"{len(white)} cuadros blancos fuera del flash planeado (p. ej. {white[:6]}).")
if frozen: MAL.append(f"{len(frozen)} tramos congelados ≥ 12 cuadros (p. ej. {frozen[:4]}): todo hold necesita su empuje.")
if len(pops) > max(3, n // 300): AVISO.append(f"{len(pops)} saltos sin planear (p. ej. {pops[:8]}): mira esos cuadros en las hojas.")
elif pops: AVISO.append(f"Saltos sin planear en {pops}: míralos en las hojas.")

R.append("\nPOR TOMA  (luma media / desviación / p2 / p98 / saturación media; medianas de la toma)")
R.append("  referencia del día: luma media ~0,57 (0,43–0,54 por video), p2 0,03–0,11, p98 0,9–1,0, saturación 0,38–0,65")
for s in shots or [{"id": 0, "a": 0, "b": n}]:
    a, b = s["a"], min(s["b"], n)
    if a >= b: continue
    vals = {k: float(np.median(stats[k][a:b])) for k in ("mean", "std", "p2", "p98", "sat")}
    R.append(f"  toma {s['id']:>2} c{a}-{b - 1}: " + " / ".join(f"{vals[k]:.3f}" for k in ("mean", "std", "p2", "p98", "sat")))
    if vals["mean"] < 0.25: AVISO.append(f"La toma {s['id']} es muy oscura (luma {vals['mean']:.2f}).")
    if vals["sat"] < 0.25: AVISO.append(f"La toma {s['id']} está apagada (saturación {vals['sat']:.2f}; la referencia 0,38–0,65).")
np.savez(os.path.join(out, "por-cuadro.npz"), diff=diff, **stats)

# hojas de 2 s: 10 x 6 cuadros (vertical) o 6 x 10 (horizontal), con el número de cuadro (solo para revisar)
cw, ch = (108, 192) if vertical else (192, 108)
cols, rows = (10, 6) if vertical else (6, 10)
hojas = []
for k in range(0, n, 60):
    S = Image.new("RGB", (cw * cols, ch * rows), "black"); d = ImageDraw.Draw(S)
    for j in range(min(60, n - k)):
        x, y = (j % cols) * cw, (j // cols) * ch
        S.paste(Image.fromarray(F[k + j]).resize((cw, ch)), (x, y))
        d.rectangle([x, y, x + 34, y + 12], fill="black"); d.text((x + 2, y + 1), str(k + j), fill="yellow")
    p = os.path.join(out, f"hoja_{k:04d}.jpg"); S.save(p, quality=85); hojas.append(p)
R.append(f"\nHOJAS {len(hojas)} en {out} (hoja_NNNN.jpg, 60 cuadros = 2 s cada una)")
R.append("\nVEREDICTO")
R += [f"✘ {m}" for m in MAL] + [f"⚠ {a}" for a in AVISO] + ([] if MAL else ["✔ Sin errores."])
open(os.path.join(out, "informe.md"), "w", encoding="utf-8").write("\n".join(R) + "\n")
print("\n".join(R))
sys.exit(1 if MAL else 0)
