# Comprobación del ESTILO de un motion graphics de Flujo contra las referencias MEDIDAS (video-flujo/MEDIDAS.md):
# mide el render con medir-estilo.py y compara cada número con el rango de las referencias. Lo que se sale lleva un
# consejo concreto. No juzga la idea (eso es libre): juzga si se mueve, se ve y suena como un motion graphics de oficio.
#
# Uso: python comprobar-estilo.py <video.mp4> [carpeta-salida] [--sin-ocr]
# Sale con 1 si hay ✘ (lejos de todas las referencias); los ⚠ se miran.
import importlib.util, json, os, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("medir", os.path.join(AQUI, "medir-estilo.py"))
medir = importlib.util.module_from_spec(spec); spec.loader.exec_module(medir)

# (tema, medida, campo, mínimo, máximo, grave_si_fuera_de, consejo)
# Rangos de las referencias medidas (R1 agencia, R4 spot de música; ver MEDIDAS.md), con un margen.
REGLAS = [
    ("movimiento", "tramo_quieto_max_s", None, None, 1.0, 1.8, "un tramo quieto demasiado largo: nada se queda quieto más de ~0,7–0,9 s salvo el reposo final"),
    ("movimiento", "cuadros_quietos_pct", None, None, 25, 45, "demasiados cuadros quietos (las referencias: 13–19 %): empuje lento de cámara, fondo vivo, algo que respira"),
    ("movimiento", "velocidad_de_lo_que_mas_se_mueve", "p50", 0.9, None, 0.5, "lo que se mueve va lento (referencias: 1,3–1,5 % del lado por cuadro): entradas más rápidas con ease-out, menos deriva"),
    ("cortes", "cambios_por_10s", None, 7.0, 12.0, 4.0, "ritmo de escena lento (referencias: ~9 cambios cada 10 s, una escena cada ~0,8 s): parte las escenas largas, cambia de palabra o de encuadre en cada frase corta"),
    ("cortes", "escena_dura_s", "p90", None, 2.2, 3.5, "hay escenas demasiado largas (p90 de las referencias: 1,5–2,1 s)"),
    ("color", "colores_que_pesan", None, None, 3, 5, "paleta ancha: las referencias usan un fondo neutro y UN acento (2–3 colores con peso)"),
    ("color", "acento_pct", "p50", None, 2.0, 6.0, "el acento ocupa demasiado (mediana de las referencias: 0,02–0,13 % del cuadro): úsalo en la palabra clave y en golpes cortos, no de fondo"),
    ("color", "vineta", "p50", 0.85, None, 0.65, "viñeta demasiado marcada (esquinas/bordes de las referencias ≈ 1,0): las esquinas casi como los bordes"),
    ("composicion", "ocupacion", "p50", None, 0.045, 0.09, "demasiado lleno (las referencias ocupan 1,6–3 % con mucho aire): un elemento protagonista y espacio negativo"),
    ("composicion", "elementos", "p50", None, 3, 5, "demasiados elementos a la vez (referencias: 2)"),
    ("tipografia", "vida_texto_s", "p50", None, 1.0, 2.0, "los textos viven demasiado (referencias: 0,4 s de mediana): tipografía cinética, una o dos palabras que se reemplazan al ritmo de la voz"),
    ("tipografia", "alto_letra_pct_lado_corto", "p50", 3.5, 9.0, None, "tamaño de letra fuera del rango de las referencias (4,9–5,3 % del lado corto para el texto principal)"),
    ("tipografia", "centrado_pct", None, 40, None, 20, "poco texto centrado (referencias: 52–54 %): el titular va al centro óptico"),
    ("ritmo", "visual_a_2_cuadros_de_un_golpe_pct", None, 40, None, 25, "los movimientos no caen en los golpes de la música (referencias: 55–61 % a ≤2 cuadros): música con pulso y entradas/transiciones en el golpe"),
    ("ritmo", "golpes_audio_por_s", None, 2.5, None, 1.5, "audio sin pulso (referencias: ~3,4 golpes por segundo): música con ritmo debajo de la voz y efectos en cada transición"),
]


def valor(r, tema, medida, campo):
    v = r.get(tema, {}).get(medida)
    if isinstance(v, dict): v = v.get(campo or "p50")
    return v


def main():
    a = sys.argv[1:]
    if not a: print("Uso: python comprobar-estilo.py <video.mp4> [salida] [--sin-ocr]"); sys.exit(2)
    vid = a[0]
    out = a[1] if len(a) > 1 and not a[1].startswith("--") else os.path.join(os.path.dirname(os.path.abspath(vid)), "estilo")
    sys.argv = ["medir-estilo.py", vid, out] + (["--sin-ocr"] if "--sin-ocr" in a else [])
    import contextlib, io
    with contextlib.redirect_stdout(io.StringIO()): medir.main()
    r = json.load(open(os.path.join(out, "medidas.json")))
    mal, aviso, filas = [], [], []
    for tema, medida, campo, lo, hi, grave, consejo in REGLAS:
        v = valor(r, tema, medida, campo)
        if v is None: continue
        filas.append(f"  {tema}.{medida}{'.' + campo if campo else ''}: {v}")
        fuera = (lo is not None and v < lo) or (hi is not None and v > hi)
        if not fuera: continue
        lejos = grave is not None and ((lo is not None and v < lo and v < grave) or (hi is not None and v > hi and v > grave))
        txt = f"{medida} = {v} (rango {lo if lo is not None else '—'}–{hi if hi is not None else '—'}): {consejo}"
        (mal if lejos else aviso).append(txt)
    print("ESTILO (medido como las referencias de MEDIDAS.md)")
    print("\n".join(filas))
    for x in mal: print(f"✘ Estilo · {x}")
    for x in aviso: print(f"⚠ Estilo · {x}")
    if not mal and not aviso: print("✔ Dentro del rango de las referencias.")
    sys.exit(1 if mal else 0)


if __name__ == "__main__":
    main()
