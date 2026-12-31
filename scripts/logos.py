"""Downloads the logos of a video as 256 px squares and puts them all in one picture to check them.

    python3 logos.py openai "github=x:github" "discord=sitio:discord.com" "marca=https://.../logo.png"

Each logo is a name and, after "=", where it comes from: the picture of an X account, the icon of a website or the
address of an image. With only the name, both places are tried. They go to public/logos/<name>.png, and the picture with
all of them to fuentes/logos/hoja.png. Run it in the folder of the project.
"""
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

from PIL import Image, ImageOps

LADO = 256
MINIMO = 64
LOGOS, HOJA = Path("public/logos"), Path("fuentes/logos/hoja.png")


def de_x(cuenta):
    return f"https://unavatar.io/x/{quote(cuenta, safe='')}?fallback=false"


def de_sitio(dominio):
    return f"https://www.google.com/s2/favicons?domain={quote(dominio, safe='')}&sz={LADO}"


def direcciones(origen):
    tipo, _, valor = origen.partition(":")
    if tipo in ("http", "https"):
        return [origen]
    if tipo == "sitio" and valor:
        return [de_sitio(valor)]
    cuenta = re.sub(r"\s+", "", valor if tipo == "x" and valor else origen)
    return [de_x(cuenta), de_sitio(f"{cuenta.lower()}.com")]


def traer(pedido):
    nombre, _, origen = pedido.partition("=")
    motivos = []
    for direccion in direcciones(origen or nombre):
        try:
            with urlopen(Request(direccion, headers={"User-Agent": "Mozilla/5.0"}), timeout=25) as respuesta:
                logo = Image.open(BytesIO(respuesta.read())).convert("RGBA")
            if min(logo.size) >= MINIMO:
                destino = LOGOS / (re.sub(r"[\\/:]+", "-", nombre) + ".png")
                ImageOps.pad(logo, (LADO, LADO), Image.LANCZOS, color=(0, 0, 0, 0)).save(destino)
                return f"✔ {nombre}: {destino}"
            motivos.append(f"mide solo {min(logo.size)} px")
        except Exception as error:  # any failure leads to the next place
            motivos.append(str(error))
    return f"✘ {nombre}: no se encontró ({'; '.join(motivos)}). Prueba con {nombre}=sitio:<dominio>."


def hacer_hoja():
    logos = sorted(LOGOS.glob("*.png"))
    if not logos:
        return
    hoja = Image.new("RGB", (LADO * len(logos), LADO), "white")
    for i, ruta in enumerate(logos):
        logo = Image.open(ruta).convert("RGBA").resize((LADO, LADO))
        hoja.paste(logo, (LADO * i, 0), logo)
    HOJA.parent.mkdir(parents=True, exist_ok=True)
    hoja.save(HOJA)
    print(f"Míralos en {HOJA}, de izquierda a derecha: {', '.join(r.stem for r in logos)}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    LOGOS.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as hilos:
        print(*hilos.map(traer, sys.argv[1:]), sep="\n")
    hacer_hoja()
