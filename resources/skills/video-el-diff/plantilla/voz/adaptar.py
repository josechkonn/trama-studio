"""
Adapta el video a una narración grabada por fuera, en lugar de la de edge-tts.

Toma la transcripción con tiempos por palabra de fuentes/voz/palabras.json (WhisperX, con los procesos de
TRAMA) y la empareja con las palabras del guion. Las que coinciden fijan el tiempo; las que no (cifras, nombres que
el guion escribe como se pronuncian) se reparten el hueco entre sus vecinas según su largo. Un beat sin palabras
(`say` vacío, "…") ocupa la pausa tras la última palabra del anterior.

Antes de emparejar, compara la voz con el guion palabra por palabra y corrige los `say` de guion.json con lo que
Whisper transcribió (la voz manda): si el locutor dijo «suspendió» y el guion decía «suspensión», el subtítulo
queda «suspendió». Guarda el guion.json corregido para que los renders siguientes lo lleven.

Escribe src/timeline.json con un solo audio, public/voz/narracion.wav.
"""

import copy
import difflib
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FPS = 30
INICIO = 0.3  # el audio empieza aquí; la voz ya trae su propio silencio inicial
ADELANTO = 0.05  # el corte de un beat va justo antes de su primera palabra
ADELANTO_PARRAFO = 0.15  # y un poco más en el primero de cada párrafo, para la interferencia
COLA = 0.8  # tras la última palabra
MINIMO = 0.9  # parte del guion que tiene que estar en la voz

sys.stdout.reconfigure(encoding="utf-8")


def palabras(texto: str) -> list[str]:
    return [p for p in texto.split() if re.search(r"\w", p)]


def normal(p: str) -> str:
    p = unicodedata.normalize("NFD", p.lower())
    return "".join(c for c in p if c.isalnum() and unicodedata.category(c) != "Mn")


def duracion(archivo: Path) -> float:
    salida = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(archivo)],
        capture_output=True, text=True, check=True,
    )
    return float(salida.stdout.strip())


def tiempos(guion_pal: list[str], oidas: list[dict]) -> tuple[list[tuple[float, float]], int]:
    a = [normal(p) for p in guion_pal]
    b = [normal(w["text"]) for w in oidas]
    fijo: list[tuple[float, float] | None] = [None] * len(a)
    pareja: list[int | None] = [None] * len(a)  # la palabra oída que le toca a cada una del guion
    emparejadas = 0
    for bloque in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(bloque.size):
            w = oidas[bloque.b + k]
            fijo[bloque.a + k] = (w["start"], w["end"])
            pareja[bloque.a + k] = bloque.b + k
            emparejadas += 1
    # Rellena los huecos entre anclas, repartiendo por número de letras. Si entre las dos anclas hay palabras oídas
    # sin pareja (la cifra "6.1" donde el guion dice "seis punto uno"), el hueco es lo que duran ellas: así no se
    # come la pausa que haya antes o después.
    i = 0
    while i < len(a):
        if fijo[i] is not None:
            i += 1
            continue
        j = i
        while j < len(a) and fijo[j] is None:
            j += 1
        bi = pareja[i - 1] + 1 if i > 0 else 0
        bj = pareja[j] if j < len(a) else len(oidas)
        if bj > bi:
            desde, hasta = oidas[bi]["start"], oidas[bj - 1]["end"]
        else:
            desde = fijo[i - 1][1] if i > 0 else 0.0
            hasta = fijo[j][0] if j < len(a) else oidas[-1]["end"]
        largos = [max(1, len(a[k])) for k in range(i, j)]
        total = sum(largos)
        t = desde
        for k, largo in zip(range(i, j), largos):
            d = (hasta - desde) * largo / total
            fijo[k] = (t, t + d)
            t += d
        i = j
    return fijo, emparejadas


# ── Corrección automática: la voz manda ──────────────────────────────────────
# Antes de emparejar, las palabras que Whisper transcribió distinto del guion se corrigen en guion.json.
# Así el subtítulo muestra lo que se oye, no lo que el guion decía.

def _con_puntuacion(original: str, nuevo: str) -> str:
    """Reemplaza el texto pero preserva la puntuación final del token original: «suspensión,» → «suspendió,»."""
    cola = re.search(r"[^\w]+$", original)
    return nuevo + (cola.group() if cola else "")


def _mmss(s: float) -> str:
    return f"{int(s // 60)}:{s % 60:04.1f}"


def corregir_guion(guion: dict, oidas: list[dict]) -> tuple[dict, list[str]]:
    """
    Corrige los `say` del guion con lo que Whisper transcribió (la voz manda). Devuelve el guion actualizado y la
    lista de cambios hechos.
    """
    # Todas las palabras del guion, con su posición (párrafo, beat, posición en el split)
    tokens, posiciones = [], []
    for ip, parrafo in enumerate(guion["parrafos"]):
        for ib, beat in enumerate(parrafo["beats"]):
            partes = beat["say"].split()
            for pos, p in enumerate(partes):
                if re.search(r"\w", p):
                    tokens.append(p)
                    posiciones.append((ip, ib, pos))

    a = [normal(p) for p in tokens]
    b = [normal(w["text"]) for w in oidas]
    bloques = difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks()

    correcciones: list[str | None] = list(tokens)  # None = omitir, str = nuevo texto
    cambios: list[str] = []
    ga, va = 0, 0

    for bloque in bloques:
        gi, vi, n = bloque.a, bloque.b, bloque.size
        tramo_g, tramo_v = tokens[ga:gi], oidas[va:vi]

        if tramo_g and tramo_v and normal(" ".join(tramo_g)) != normal(" ".join(w["text"] for w in tramo_v)):
            cambios.append(f"  {_mmss(tramo_v[0]['start'])}  «{' '.join(tramo_g)}» → «{' '.join(w['text'] for w in tramo_v)}»")
            if len(tramo_g) == len(tramo_v):
                for k in range(len(tramo_g)):
                    correcciones[ga + k] = _con_puntuacion(tramo_g[k], tramo_v[k]["text"])
            else:
                correcciones[ga] = " ".join(w["text"] for w in tramo_v)
                for k in range(1, len(tramo_g)):
                    correcciones[ga + k] = None
        elif tramo_g and not tramo_v:
            # Palabras vacías (de, la, que) omitidas solas: no vale la pena quitarlas.
            vacias = {"a", "al", "como", "con", "de", "del", "el", "en", "es", "la", "las", "le", "les", "lo",
                       "los", "no", "o", "para", "por", "que", "se", "si", "su", "un", "una", "y", "ya"}
            if any(normal(g) not in vacias for g in tramo_g):
                cambios.append(f"         «{' '.join(tramo_g)}» → (omitido)")
                for k in range(len(tramo_g)):
                    correcciones[ga + k] = None

        ga = gi + n
        va = vi + n

    if not cambios:
        return guion, []

    guion_nuevo = copy.deepcopy(guion)
    idx = 0
    for ip, parrafo in enumerate(guion_nuevo["parrafos"]):
        for ib, beat in enumerate(parrafo["beats"]):
            partes = beat["say"].split()
            pos_palabras = [pos for pos, p in enumerate(partes) if re.search(r"\w", p)]
            nuevas, eliminar = list(partes), set()
            for k, pos in enumerate(pos_palabras):
                corr = correcciones[idx + k]
                if corr is None:
                    eliminar.add(pos)
                else:
                    nuevas[pos] = corr
            beat["say"] = " ".join(p for i, p in enumerate(nuevas) if i not in eliminar)
            idx += len(pos_palabras)

    return guion_nuevo, cambios


def main() -> None:
    guion = json.loads((RAIZ / "guion.json").read_text(encoding="utf8"))
    oidas = json.loads((RAIZ / "fuentes" / "voz" / "palabras.json").read_text(encoding="utf8"))["words"]
    wav = RAIZ / "public" / "voz" / "narracion.wav"

    # Corrige los say del guion con lo que transcribió Whisper antes de emparejar: la voz manda.
    guion, cambios_voz = corregir_guion(guion, oidas)
    if cambios_voz:
        print(f"Subtítulos: {len(cambios_voz)} corrección{'es' if len(cambios_voz) != 1 else ''} (la voz manda):")
        for c in cambios_voz:
            print(c)
        (RAIZ / "guion.json").write_text(json.dumps(guion, ensure_ascii=False, indent=1), encoding="utf8")
        print()

    lista = []  # (parrafo, beat, palabra)
    for parrafo in guion["parrafos"]:
        for b in parrafo["beats"]:
            for p in palabras(b["say"]):
                lista.append((parrafo["id"], b, p))
    marcas, emparejadas = tiempos([p for _, _, p in lista], oidas)
    parte = emparejadas / max(1, len(lista))
    print(f"{emparejadas}/{len(lista)} palabras del guion ({parte:.0%}) encontradas en la voz ({len(oidas)} oídas)")
    if parte < MINIMO:
        print(f"AVISO: menos del {MINIMO:.0%}: el `say` de guion.py no coincide con lo que se grabó (o faltan escenas).")

    beats = []
    k = 0
    ultima = 0.0  # fin de la última palabra dicha
    for parrafo in guion["parrafos"]:
        for n, b in enumerate(parrafo["beats"]):
            cuantas = len(palabras(b["say"]))
            mis = [(lista[k + i][2], marcas[k + i]) for i in range(cuantas)]
            k += cuantas
            adelanto = ADELANTO_PARRAFO if n == 0 else ADELANTO
            inicio = INICIO + (mis[0][1][0] - adelanto if mis else ultima)
            inicio = max(inicio, beats[-1]["inicio"]) if beats else 0.0
            ultima = mis[-1][1][1] if mis else ultima
            beats.append({
                "id": b["id"],
                "inicio": round(inicio, 3),
                "palabras": [{"t": t, "s": round(INICIO + s, 3), "e": round(INICIO + e, 3)} for t, (s, e) in mis],
                "v": b["v"],
            })
    largo = duracion(wav)
    total = max(INICIO + largo, round(INICIO + ultima, 3) + COLA)
    for i, b in enumerate(beats):
        b["fin"] = beats[i + 1]["inicio"] if i + 1 < len(beats) else total
    linea = {
        "fps": FPS,
        "formato": guion.get("formato", "vertical"),  # Video.tsx: un short (vertical) se compone entero en 1080x1920
        "gancho": guion.get("gancho", ""),  # el rótulo fijo de arriba de un short
        "duracion": total,
        "parrafos": [{"id": "narracion", "src": "voz/narracion.wav", "inicio": INICIO, "duracion": largo}],
        "beats": beats,
    }
    (RAIZ / "src" / "timeline.json").write_text(json.dumps(linea, ensure_ascii=False, indent=1), encoding="utf8")
    print(f"{len(beats)} beats, {total:.1f} s")
    for b in beats:
        texto = " ".join(p["t"] for p in b["palabras"][:6])
        print(f"{b['id']} {b['inicio']:7.2f} {b['fin'] - b['inicio']:5.2f}s {b['v']['tipo']:<12} {texto}")


if __name__ == "__main__":
    main()
