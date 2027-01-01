"""Numbers written with digits, said in words in Spanish: "214.000" -> "doscientos catorce mil", "15%" -> "quince por ciento".

    python3 cifras.py guion.md subtitulos.txt      rewrites the files that have digits
    python3 cifras.py < texto                      prints the text converted

A dot or comma before exactly three digits separates thousands; otherwise it marks decimals.
"""
import re
import sys
from pathlib import Path

SUELTOS = [
    "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve",
    "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve",
    "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve",
]
REDONDOS = {
    30: "treinta", 40: "cuarenta", 50: "cincuenta", 60: "sesenta", 70: "setenta", 80: "ochenta", 90: "noventa",
    100: "ciento", 200: "doscientos", 300: "trescientos", 400: "cuatrocientos", 500: "quinientos",
    600: "seiscientos", 700: "setecientos", 800: "ochocientos", 900: "novecientos",
}
DINERO = {"$": ("dólar", "dólares"), "€": ("euro", "euros"), "£": ("libra", "libras")}
ESCALAS = [(10**6, "un millón", "millones"), (1000, "mil", "mil")]
NUMERO = re.compile(r"([$€£]?)(\d{1,3}(?:[.,]\d{3})+(?!\d)|\d+)(?:([.,])(\d+))?(%?)")


def decir(n, ante_nombre=False):
    """A whole number in words. Before a noun, a final "uno" is shortened: "veintiún mil", "un dólar"."""
    if n >= 10**12:
        return deletrear(str(n))
    partes = []
    for valor, singular, plural in ESCALAS:
        veces, n_resto = divmod(n, valor)
        if veces:
            partes.append(singular if veces == 1 else f"{decir(veces, True)} {plural}")
            n = n_resto
    if n == 100:
        partes.append("cien")
    elif n or not partes:
        if n > 100:
            partes.append(REDONDOS[n // 100 * 100])
            n %= 100
        if n >= 30:
            partes.append(REDONDOS[n // 10 * 10])
            n %= 10
            if n:
                partes.append("y")
        if n or not partes:
            partes.append(SUELTOS[n])
    dicho = " ".join(partes)
    if ante_nombre and dicho.endswith("uno"):
        dicho = dicho[:-3] + ("ún" if dicho.endswith("veintiuno") else "un")
    return dicho


def deletrear(digitos):
    return " ".join(SUELTOS[int(d)] for d in digitos)


def _reemplazo(hallado):
    signo, entero, separador, decimales, porciento = hallado.groups()
    entero = re.sub(r"\D", "", entero)
    if entero != "0" and entero.startswith("0"):
        dicho = deletrear(entero)
    else:
        dicho = decir(int(entero), ante_nombre=bool(signo) and not decimales)
    if decimales:
        juntos = len(decimales) <= 2 and not decimales.startswith("0")
        dicho += f" {'punto' if separador == '.' else 'coma'} {decir(int(decimales)) if juntos else deletrear(decimales)}"
    if porciento:
        dicho += " por ciento"
    if signo:
        dicho += f" {DINERO[signo][int(entero) != 1 or bool(decimales)]}"
    return dicho


def en_letra(texto):
    """The text with every number in words and everything else untouched."""
    return re.sub(r"(?<!\w)%", "por ciento", NUMERO.sub(_reemplazo, texto))


def principal(rutas):
    if not rutas:
        sys.stdout.write(en_letra(sys.stdin.read()))
    for archivo in filter(Path.is_file, map(Path, rutas)):
        antes = archivo.read_text(encoding="utf-8")
        despues = en_letra(antes)
        if despues != antes:
            archivo.write_text(despues, encoding="utf-8")
        print(f"{archivo.name}: {'cifras pasadas a letra' if despues != antes else 'no tenía cifras'}")


if __name__ == "__main__":
    principal(sys.argv[1:])
