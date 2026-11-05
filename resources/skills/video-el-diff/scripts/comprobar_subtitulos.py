"""
Compara palabra por palabra lo que Whisper transcribió (fuentes/voz/palabras.json) con lo que dice el guion
(guion.json) y corrige guion.json automáticamente: la voz manda. Si la voz dijo algo distinto del guion,
el say de cada beat se actualiza para que el subtítulo muestre lo que se oye.

    python <skill>/scripts/comprobar_subtitulos.py      (en la raíz del episodio)

Tipos de discrepancia que corrige:
- Sustitución: el guion dice «suspensión» y la voz dijo «suspendió» → el say queda «suspendió».
- Omisión: la voz se saltó palabras del guion → se quitan del say.
No toca:
- Cifras: «90%» en el guion vs «noventa por ciento» en la voz → son la misma cosa.
- Palabras funcionales vacías: «de», «la», «que» añadidas o quitadas solas → no cambian el subtítulo.
- Inserciones de la voz: palabras que el locutor añadió al guion → se ignoran (no están en el guion.json).

Después de corregir guion.json hay que volver a correr `python voz/adaptar.py` para regenerar timeline.json.
"""

import copy
import difflib
import json
import re
import sys
import unicodedata
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

# Una sustitución cuya raíz es la misma (los primeros N caracteres coinciden) no cambia el sentido.
RAIZ_MIN = 5
# Similitud mínima para reportar que dos palabras suenan parecido.
PARECIDO = 0.6
# Palabras funcionales: si faltan o sobran solas, no tocan el say.
VACIAS = set(
    "a al como con de del el en es la las le les lo los no o para por que se si su un una y ya".split()
)


def normal(p: str) -> str:
    """Minúsculas, sin acentos ni signos: para comparar."""
    p = unicodedata.normalize("NFD", p.lower())
    return "".join(c for c in p if c.isalnum() and unicodedata.category(c) != "Mn")


def raiz(p: str) -> str:
    """Los primeros caracteres de la palabra normalizada: «suspendió» y «suspensión» comparten raíz."""
    n = normal(p)
    return n[:RAIZ_MIN] if len(n) >= RAIZ_MIN else n


def es_cifra(p: str) -> bool:
    """Si la palabra contiene cifras, porcentajes o monedas: la voz las dice con letra y el guion con dígitos."""
    return bool(re.search(r"[\d$%¢€£]", p))


def mmss(s: float) -> str:
    return f"{int(s // 60)}:{s % 60:04.1f}"


def tokens_guion(guion: dict) -> tuple[list[str], list[tuple[int, int, int]]]:
    """
    Tokens del guion (palabras con su puntuación) y mapa (ip, ib, pos_en_split) de cada uno.
    Solo los que tienen letras o dígitos.
    """
    tokens, mapa = [], []
    for ip, parrafo in enumerate(guion["parrafos"]):
        for ib, beat in enumerate(parrafo["beats"]):
            partes = beat["say"].split()
            for pos, p in enumerate(partes):
                if re.search(r"\w", p):
                    tokens.append(p)
                    mapa.append((ip, ib, pos))
    return tokens, mapa


def _con_puntuacion(original: str, nuevo: str) -> str:
    """
    Reemplaza el texto pero preserva la puntuación final del token original.
    «suspensión,» → «suspendió,»
    """
    cola = re.search(r"[^\w]+$", original)
    return nuevo + (cola.group() if cola else "")


def corregir(raiz_ep: Path, guion: dict, guion_pal: list[str], mapa: list[tuple[int, int, int]],
             oidas: list[dict]) -> tuple[dict, list[str]]:
    """
    Corrige el guion para que sus say coincidan con lo que transcribió Whisper.
    Devuelve el guion actualizado y la lista de cambios hechos (vacía si no hubo ninguno).
    """
    a = [normal(p) for p in guion_pal]
    b = [normal(w["text"]) for w in oidas]
    bloques = difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks()

    # correcciones[i] = None (omitir), str (nuevo texto) o str idéntico (sin cambio)
    correcciones: list[str | None] = list(guion_pal)

    ga, va = 0, 0
    cambios: list[str] = []

    for bloque in bloques:
        gi, vi, n = bloque.a, bloque.b, bloque.size
        tramo_g = guion_pal[ga:gi]
        tramo_v = oidas[va:vi]

        if tramo_g and tramo_v:
            texto_g = " ".join(tramo_g)
            texto_v = " ".join(w["text"] for w in tramo_v)
            if normal(texto_g) != normal(texto_v):
                when = mmss(tramo_v[0]["start"])
                cambios.append(f"  {when}  «{texto_g}» → «{texto_v}»")
                if len(tramo_g) == len(tramo_v):
                    # Misma cantidad de tokens: reemplazar 1 a 1 preservando puntuación
                    for k in range(len(tramo_g)):
                        correcciones[ga + k] = _con_puntuacion(tramo_g[k], tramo_v[k]["text"])
                else:
                    # Distinta cantidad: texto de la voz en el primer token, borrar el resto
                    correcciones[ga] = texto_v
                    for k in range(1, len(tramo_g)):
                        correcciones[ga + k] = None

        elif tramo_g:
            # Omisión: la voz no dijo estas palabras del guion
            if any(normal(g) not in VACIAS and not es_cifra(g) for g in tramo_g):
                texto_g = " ".join(tramo_g)
                cambios.append(f"         «{texto_g}» → (omitido, la voz no lo dijo)")
                for k in range(len(tramo_g)):
                    correcciones[ga + k] = None

        ga = gi + n
        va = vi + n

    if not cambios:
        return guion, []

    # Reconstruir el guion con las correcciones, beat por beat
    guion_nuevo = copy.deepcopy(guion)
    idx = 0
    for ip, parrafo in enumerate(guion_nuevo["parrafos"]):
        for ib, beat in enumerate(parrafo["beats"]):
            partes = beat["say"].split()
            pos_palabras = [pos for pos, p in enumerate(partes) if re.search(r"\w", p)]
            n_pal = len(pos_palabras)

            nuevas = list(partes)
            eliminar = set()
            for k, pos in enumerate(pos_palabras):
                corr = correcciones[idx + k]
                if corr is None:
                    eliminar.add(pos)
                else:
                    nuevas[pos] = corr

            beat["say"] = " ".join(p for i, p in enumerate(nuevas) if i not in eliminar)
            idx += n_pal

    return guion_nuevo, cambios


def comprobar_subtitulos(raiz_ep: Path) -> bool:
    """
    Compara la voz con el guion y corrige guion.json si hay diferencias (la voz manda).
    Devuelve True siempre (los problemas se autocorrigen).
    """
    guion_path = raiz_ep / "guion.json"
    palabras_path = raiz_ep / "fuentes" / "voz" / "palabras.json"

    if not guion_path.exists():
        return True  # aún no se armó el episodio
    if not palabras_path.exists():
        return True

    guion = json.loads(guion_path.read_text(encoding="utf8"))
    oidas = json.loads(palabras_path.read_text(encoding="utf8"))["words"]
    guion_pal, mapa = tokens_guion(guion)

    if not guion_pal or not oidas:
        return True

    guion_nuevo, cambios = corregir(raiz_ep, guion, guion_pal, mapa, oidas)

    if not cambios:
        print(f"\n✅ Subtítulos: la voz coincide con el guion ({len(guion_pal)} palabras).")
        return True

    print(f"\nSUBTÍTULOS: {len(cambios)} diferencia{'s' if len(cambios) != 1 else ''} voz≠guion → corregidas en guion.json:")
    for c in cambios:
        print(c)

    guion_path.write_text(json.dumps(guion_nuevo, ensure_ascii=False, indent=1), encoding="utf8")
    print(f"\n  ✅ guion.json actualizado. Vuelve a correr `python voz/adaptar.py` para regenerar timeline.json.")
    print(f"  ⚠️  guion.py no se toca: si lo regeneras, actualiza sus `say` a mano con estos cambios.")
    return True


if __name__ == "__main__":
    raiz_ep = Path.cwd()
    comprobar_subtitulos(raiz_ep)
    sys.exit(0)
