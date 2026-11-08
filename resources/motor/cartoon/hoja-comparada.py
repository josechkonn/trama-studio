# Hoja comparada para la revisión del look (el sbs_sheet.py de la skill): fila 1 = nuestros cuadros, fila 2 = cuadros de
# referencia, todos a la misma altura. Las referencias se bajan con traer-referencias.mjs (no viajan con la app).
# Uso: python hoja-comparada.py salida.jpg --nuestros a.jpg b.jpg ... --ref r1.jpg r2.jpg ... [--h 640]
import sys
from PIL import Image

args = sys.argv[1:]
if not args:
    print("Uso: python hoja-comparada.py salida.jpg --nuestros a.jpg ... --ref r1.jpg ... [--h 640]"); sys.exit(2)
out, rows, cur, h = args[0], {"--nuestros": [], "--ref": []}, None, 640
i = 1
while i < len(args):
    a = args[i]
    if a in ("--ours",): a = "--nuestros"
    if a in rows: cur = a
    elif a == "--h": h = int(args[i + 1]); i += 1
    elif cur: rows[cur].append(a)
    i += 1


def row(paths):
    ims = [Image.open(p).convert("RGB") for p in paths]
    ims = [im.resize((round(im.width * h / im.height), h), Image.LANCZOS) for im in ims]
    r = Image.new("RGB", (sum(im.width for im in ims) + 8 * (len(ims) - 1), h), "white")
    x = 0
    for im in ims:
        r.paste(im, (x, 0)); x += im.width + 8
    return r


rs = [row(rows[k]) for k in ("--nuestros", "--ref") if rows[k]]
W = max(r.width for r in rs)
S = Image.new("RGB", (W, sum(r.height for r in rs) + 16 * (len(rs) - 1)), "white")
y = 0
for r in rs:
    S.paste(r, (0, y)); y += r.height + 16
S.save(out, quality=88)
print(out, S.size)
