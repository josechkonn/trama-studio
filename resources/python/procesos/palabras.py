"""Words with their place in time, and what is done with them after hearing them."""
import re
import unicodedata
from dataclasses import dataclass, field
from difflib import SequenceMatcher

from cifras import en_letra

PAUSA = 0.6
FRASE_MAX = 12.0
PARECIDO = 0.8
# Short words that appear in any sentence of each language and rarely in the others.
COMUNES = {
    "es": "el los las que con una pero como más está esto muy porque para hay del y",
    "en": "the and is of to that this with you are it was for have not what",
    "pt": "não uma você com os as do da em para isso mais mas são muito e",
    "fr": "le les des est une dans vous pas pour que c'est avec sur qui et nous",
    "it": "il che di non è una per sono con gli della questo anche più ma e",
    "de": "der die das und ist nicht ein eine ich mit zu wir auf auch für es",
}


@dataclass
class Palabra:
    texto: str
    inicio: float | None = None
    fin: float | None = None


@dataclass
class Tramo:
    """A stretch of the voice with what is said in it, in seconds from the beginning of the file."""

    inicio: float
    fin: float
    palabras: list[Palabra] = field(default_factory=list)


def repartir(textos, inicio, fin):
    """Shares a stretch of time among some words, more to the longer ones."""
    letras = sum(map(len, textos)) or 1
    salida, reloj = [], inicio
    for texto in textos:
        hasta = reloj + (fin - inicio) * len(texto) / letras
        salida.append(Palabra(texto, reloj, hasta))
        reloj = hasta
    return salida


def completar(tramo):
    """Gives a time to the words that have none, inside the gap left by their neighbours."""
    palabras, i = tramo.palabras, 0
    while i < len(palabras):
        j = i
        while j < len(palabras) and palabras[j].inicio is None:
            j += 1
        if j > i:
            desde = palabras[i - 1].fin if i else tramo.inicio
            hasta = palabras[j].inicio if j < len(palabras) else tramo.fin
            palabras[i:j] = repartir([p.texto for p in palabras[i:j]], desde, max(desde, hasta))
        i = j + 1


def simple(texto):
    """Only letters and digits, without accents, to compare how two things sound."""
    return "".join(c for c in unicodedata.normalize("NFKD", texto.lower()) if c.isalnum())


def corregir_nombres(palabras, nombres):
    """Writes properly the names that were heard as something similar ("la Sada" for "Lazada").

    Every group of up to three words is compared with every name; the most similar ones win and never overlap.
    """
    claves = {simple(n): n for n in nombres if len(simple(n)) >= 5}
    bien_escritas = {simple(parte) for n in nombres for parte in n.split()}
    oidas = [simple(p.texto) for p in palabras]
    candidatos = []
    for i in range(len(palabras)):
        for cuantas in (1, 2, 3):
            grupo = oidas[i:i + cuantas]
            if len(grupo) < cuantas or bien_escritas.intersection(grupo):
                break
            junto = "".join(grupo)
            for clave, nombre in claves.items():
                if abs(len(junto) - len(clave)) <= 2 and (parecido := SequenceMatcher(None, junto, clave).ratio()) >= PARECIDO:
                    candidatos.append((-parecido, cuantas, i, nombre))
    cambios, ocupadas = {}, set()
    for _, cuantas, i, nombre in sorted(candidatos):
        lugar = range(i, i + cuantas)
        if ocupadas.isdisjoint(lugar):
            ocupadas.update(lugar)
            cambios[i] = (cuantas, nombre)
    salida, i = [], 0
    while i < len(palabras):
        cuantas, nombre = cambios.get(i, (1, None))
        if nombre:
            ultima = palabras[i + cuantas - 1]
            nuevas = repartir(nombre.split(), palabras[i].inicio, ultima.fin)
            nuevas[-1].texto += re.search(r"\W*$", ultima.texto)[0]
            salida += nuevas
        else:
            salida.append(palabras[i])
        i += cuantas
    return salida


def cifras_en_letra(palabras):
    """Numbers in words: the aligner only knows letters, and a "2025" would push its neighbours."""
    salida = []
    for p in palabras:
        dicha = en_letra(p.texto)
        salida += [p] if dicha == p.texto else repartir(dicha.split(), p.inicio, p.fin)
    return salida


def frases(tramos):
    """What is said, sentence by sentence: they end at a full stop, at a pause or when they get too long."""
    salida = []
    for tramo in tramos:
        abierta = []
        for p in tramo.palabras:
            if abierta and (p.inicio - abierta[-1].fin > PAUSA or p.fin - abierta[0].inicio > FRASE_MAX):
                salida.append(abierta)
                abierta = []
            abierta.append(p)
            if p.texto.endswith((".", "?", "!", "…")):
                salida.append(abierta)
                abierta = []
        if abierta:
            salida.append(abierta)
    return [{"start": round(f[0].inicio, 3), "end": round(f[-1].fin, 3), "text": " ".join(p.texto for p in f)} for f in salida]


def idioma(texto):
    """Language of a text by its commonest words, or None when it is too short to tell."""
    dichas = re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)?", texto.lower())
    if len(dichas) < 5:
        return None
    puntos = {codigo: sum(d in comunes.split() for d in dichas) for codigo, comunes in COMUNES.items()}
    mejor = max(puntos, key=puntos.get)
    return mejor if puntos[mejor] else None
