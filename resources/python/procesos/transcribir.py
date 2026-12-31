"""Transcribes a voice. It reads a JSON from its input and answers with another one.

    {"files": ["voz.wav"], "options": {"modelos": "<folder>", ...}}

The voice arrives as 16 kHz, mono, 16 bit WAV. Options:

- alineador: name of the model that adjusts the time of each word ("voxpopuli-es").
- terminos: proper names that will be said.
- cifras_en_letra: numbers in words, as they are heard.
- frases: somebody else's audio, in any language. Answers {"idioma", "segmentos": [{"start", "end", "text"}]}.

Without `frases` it answers {"words": [{"text", "start", "end"}]}. Progress goes to stderr as "@progreso 0.42".
Parakeet transcribes unless there is an NVIDIA card or TRAMA_MOTOR says "whisper". An engine is only used with its
package and its model complete; without any, it ends with FaltaTranscripcionError and the caller installs it.
"""
import json
import os
import re
import sys
import wave
from contextlib import redirect_stdout
from importlib import metadata, util
from pathlib import Path

import numpy as np

import palabras as p
from modelos_voz import MODELOS

HZ = 16000
# Parakeet needs memory with the square of the length: the voice is cut at the quietest point of this range, in seconds.
CORTE = (20, 30)
PALABRA_MAX = 1.0
# Hearing hesitations first, Whisper also writes the ones in the voice instead of cleaning them.
MULETILLAS = "Eh... bueno, este, mmm, o sea, eh, pues..."


def avanzar(parte):
    print(f"@progreso {min(1, max(0, parte)):.4f}", file=sys.stderr, flush=True)


def leer(archivo):
    with wave.open(archivo) as w:
        if w.getparams()[:3] != (1, 2, HZ):
            raise ValueError("La voz tiene que ser un WAV mono de 16 bits y 16 kHz.")
        return np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32) / 2**15


def tiene_nvidia():
    """Whether the installed torch is the NVIDIA one. Read from its files, because importing it takes seconds."""
    try:
        version = metadata.distribution("torch").locate_file("torch/version.py")
        return bool(re.search(r"^cuda\b[^=]*=\s*['\"]", Path(version).read_text(encoding="utf-8"), re.M))
    except (metadata.PackageNotFoundError, OSError):
        return False


class FaltaTranscripcionError(Exception):
    """No transcriber is complete in this Python. medicion.mjs looks for this name to repair the installation."""


def elegir_motor(modelos):
    completo = lambda paquete, modelo: bool(util.find_spec(paquete)) and MODELOS[modelo].listo(modelos)
    whisper = completo("whisperx", "whisper")
    if pedido := os.environ.get("TRAMA_MOTOR"):
        orden = [pedido]
    else:
        orden = ["whisper", "parakeet"] if whisper and tiene_nvidia() else ["parakeet", "whisper"]
    for motor in orden:
        if whisper if motor == "whisper" else completo("onnx_asr", "parakeet"):
            return motor
    raise FaltaTranscripcionError(f"Falta instalar {orden[0].capitalize()} o su descarga quedó a medias.")


def cortar(voz):
    """Beginning and end, in samples, of the pieces of a long voice."""
    minimo, maximo = (s * HZ for s in CORTE)
    bloque, inicio = HZ // 5, 0
    while len(voz) - inicio > maximo:
        zona = voz[inicio + minimo:inicio + maximo]
        # Energy of every 200 ms, every 50 ms.
        suma = np.concatenate(([0], np.cumsum(zona.astype(np.float64) ** 2)))
        energia = suma[bloque::HZ // 20] - suma[:-bloque:HZ // 20]
        corte = inicio + minimo + int(energia.argmin()) * (HZ // 20) + bloque // 2
        yield inicio, corte
        inicio = corte
    yield inicio, len(voz)


def con_parakeet(voz, modelos, avance):
    import onnx_asr

    carpeta = MODELOS["parakeet"].carpeta(modelos)
    modelo = onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v3", str(carpeta), quantization="int8", providers=["CPUExecutionProvider"]).with_timestamps()
    tramos = []
    for a, b in cortar(voz):
        tramo = p.Tramo(a / HZ, b / HZ)
        oido = modelo.recognize(voz[a:b], sample_rate=HZ) if b - a > HZ / 10 else None
        # It answers in pieces of words; the ones that begin a word carry a space.
        for pieza, segundo in zip((oido and oido.tokens) or [], (oido and oido.timestamps) or []):
            if pieza[0] == " " or not tramo.palabras:
                tramo.palabras.append(p.Palabra("", tramo.inicio + segundo))
            tramo.palabras[-1].texto += pieza.strip()
        tramo.palabras = [x for x in tramo.palabras if x.texto]
        # Only the beginnings are known: a word lasts until the next one, unless there is a pause.
        siguientes = [x.inicio for x in tramo.palabras[1:]] + [tramo.fin]
        for palabra, siguiente in zip(tramo.palabras, siguientes):
            palabra.fin = min(siguiente, palabra.inicio + PALABRA_MAX)
        tramos.append(tramo)
        avance(b / len(voz))
    return tramos, None


def con_whisper(voz, modelos, avance, nombres, en_letra, libre):
    import torch
    import whisperx

    tarjeta = torch.cuda.is_available()
    opciones = {"hotwords": ", ".join(nombres) or None}
    if not libre:
        opciones |= {"initial_prompt": MULETILLAS, "suppress_numerals": en_letra}
    modelo = whisperx.load_model(
        str(MODELOS["whisper"].carpeta(modelos)), "cuda" if tarjeta else "cpu", compute_type="float16" if tarjeta else "int8",
        threads=max(4, (os.cpu_count() or 8) // 2), language=None if libre else "es", asr_options=opciones, local_files_only=True,
    )
    oido = modelo.transcribe(voz, progress_callback=lambda ciento: avance(ciento / 100))
    return [p.Tramo(s["start"], s["end"], p.repartir(s["text"].split(), s["start"], s["end"])) for s in oido["segments"]], oido["language"]


def transcribir(archivo, opciones):
    modelos, voz = Path(opciones["modelos"]), leer(archivo)
    nombres = [n for n in (str(t).strip() for t in opciones.get("terminos") or []) if n]
    en_letra, libre = bool(opciones.get("cifras_en_letra")), bool(opciones.get("frases"))
    ajuste = None if libre else MODELOS.get(opciones.get("alineador") or "")
    if ajuste and not (util.find_spec("torchaudio") and ajuste.listo(modelos)):
        ajuste = None
    primera = 0.7 if ajuste else 1.0

    oir = lambda parte: avanzar(parte * primera)
    if elegir_motor(modelos) == "whisper":
        tramos, idioma = con_whisper(voz, modelos, oir, nombres, en_letra, libre)
    else:
        tramos, idioma = con_parakeet(voz, modelos, oir)
        for tramo in tramos:
            tramo.palabras = p.corregir_nombres(tramo.palabras, nombres)
            if en_letra:
                tramo.palabras = p.cifras_en_letra(tramo.palabras)
    if libre:
        segmentos = p.frases(tramos)
        return {"idioma": idioma or p.idioma(" ".join(s["text"] for s in segmentos)), "segmentos": segmentos}

    if ajuste:
        from alineador import Alineador

        alineador = Alineador(next(ajuste.carpeta(modelos) / nombre for nombre in ajuste.archivos))
        for i, tramo in enumerate(tramos, 1):
            if alineador.situar(voz, tramo):
                p.completar(tramo)
            avanzar(primera + (1 - primera) * i / len(tramos))
    avanzar(1)
    return {"words": [{"text": x.texto, "start": round(x.inicio, 3), "end": round(max(x.inicio, x.fin), 3)} for t in tramos for x in t.palabras]}


if __name__ == "__main__":
    # The answer is the only thing that goes to stdout: what the libraries print goes to stderr.
    pedido = json.load(sys.stdin)
    with redirect_stdout(sys.stderr):
        respuesta = transcribir(pedido["files"][0], pedido.get("options") or {})
    json.dump(respuesta, sys.stdout, ensure_ascii=False)
