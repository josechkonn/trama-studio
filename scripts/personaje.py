"""
Recorta las fotos del personaje como stickers y escribe el índice que lee Personaje.tsx.

    python -B scripts/personaje.py [proyecto]

Lee perro/pose_<nombre>.png o <personaje>/pose_<nombre>.png (las poses nuevas; perro.png sería `normal`) y deja
public/perro/<nombre>.webp (o carpeta de personaje): la silueta con un
borde blanco grueso cortado a mano (scripts/sticker.py), en un lienzo cuadrado de 900 px con el personaje apoyado abajo y
centrado, para que cambiar de pose no lo haga brincar. Si la pose tiene boca abierta (bocas/abierta_<nombre>.png), deja
también public/perro/<nombre>-abierta.webp con la misma silueta y el mismo borde: al hablar solo cambia la boca.
Las suma a src/datos/personaje.json, junto a las de la biblioteca de la marca que copió nuevo.py o marca.py.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sticker import contorno

LADO = 900
_sesion = None


def silueta(foto: Image.Image) -> Image.Image:
    """La máscara del personaje, del tamaño de la foto (rembg)."""
    global _sesion
    try:
        from rembg import new_session, remove
        _sesion = _sesion or new_session("isnet-general-use")
        a = remove(foto, session=_sesion, post_process_mask=True).getchannel("A")
        return a.point(lambda v: 0 if v < 24 else v)
    except Exception:
        # Fallback si rembg no está o si ya tiene canal alfa
        if foto.mode == "RGBA":
            return foto.getchannel("A")
        # Mascara básica por luminancia
        gris = foto.convert("L")
        return gris.point(lambda v: 0 if v > 245 else 255)


def sticker(foto: Image.Image, a: Image.Image, semilla: int) -> Image.Image:
    rgba = foto.convert("RGBA")
    rgba.putalpha(a)
    rgba = rgba.crop(a.getbbox())
    rgba.thumbnail((LADO - 80, LADO - 60), Image.LANCZOS)
    recorte = contorno(rgba, 0.03, semilla)
    recorte.thumbnail((LADO, LADO), Image.LANCZOS)
    lienzo = Image.new("RGBA", (LADO, LADO), (0, 0, 0, 0))
    lienzo.alpha_composite(recorte, ((LADO - recorte.width) // 2, LADO - recorte.height))
    return lienzo


def viejo(salida: Path, *fuentes: Path) -> bool:
    return not salida.exists() or any(salida.stat().st_mtime < f.stat().st_mtime for f in fuentes if f.exists())


def procesar_carpeta(raiz: Path) -> None:
    origen = raiz / "perro"
    destino = raiz / "public" / "perro"
    destino.mkdir(parents=True, exist_ok=True)
    
    fuentes = {"normal": origen / "perro.png"} if (origen / "perro.png").exists() else {}
    if not fuentes and (origen / "base.png").exists():
        fuentes["normal"] = origen / "base.png"
    fuentes |= {f.stem.removeprefix("pose_"): f for f in sorted(origen.glob("pose_*.png"))}
    
    datos = raiz / "src" / "datos" / "personaje.json"
    viejos = json.loads(datos.read_text(encoding="utf8")) if datos.exists() else {}
    poses = viejos.get("poses", {})
    
    for nombre, f in fuentes.items():
        salida = destino / f"{nombre}.webp"
        boca = origen / "bocas" / f"abierta_{nombre}.png"
        salida_boca = destino / f"{nombre}-abierta.webp"
        if viejo(salida, f) or (boca.exists() and viejo(salida_boca, f, boca)):
            foto = Image.open(f).convert("RGB")
            a = silueta(foto)
            semilla = sum(map(ord, nombre))
            sticker(foto, a, semilla).save(salida, "WEBP", quality=95, method=6, alpha_quality=100)
            if boca.exists():
                abierta = Image.open(boca).convert("RGB").resize(foto.size, Image.LANCZOS)
                sticker(abierta, a, semilla).save(salida_boca, "WEBP", quality=95, method=6, alpha_quality=100)
        poses[nombre] = {"cerrada": f"perro/{nombre}.webp"}
        if salida_boca.exists():
            poses[nombre]["abierta"] = f"perro/{nombre}-abierta.webp"
        print(nombre, "con boca" if salida_boca.exists() else "")
        
    datos.parent.mkdir(parents=True, exist_ok=True)
    datos.write_text(json.dumps({"poses": poses, "anclas": viejos.get("anclas", {})}, ensure_ascii=False, indent=2), encoding="utf8")


def main() -> None:
    if "--help" in sys.argv or "-h" in sys.argv:
        print(__doc__)
        sys.exit(0)
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    raiz = Path(args[0]) if args else Path.cwd()
    procesar_carpeta(raiz)


if __name__ == "__main__":
    main()
