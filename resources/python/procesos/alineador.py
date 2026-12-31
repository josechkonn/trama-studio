"""Places each word of a transcription in time, by its letters, with a wav2vec2 model of torchaudio.

What the model hears every 20 ms is matched with the letters that were said (CTC forced alignment). Words without any
letter it knows are left without time.
"""
import re

HZ = 16000
PASO = 320      # samples between one reading of the model and the next
OIDO = 400      # samples that each reading listens to
VENTANA = 10    # seconds heard at once: longer stretches take much more memory
MARGEN = 1      # seconds heard on both sides of a window, and discarded, so that no word is cut


class Alineador:
    def __init__(self, archivo):
        import torch
        import torchaudio

        self.torch, self.funciones = torch, torchaudio.functional
        paquete = torchaudio.pipelines.VOXPOPULI_ASR_BASE_10K_ES
        self.modelo = paquete.get_model(dl_kwargs={"model_dir": str(archivo.parent), "file_name": archivo.name}).eval()
        self.numero = {letra: n for n, letra in enumerate(paquete.get_labels())}

    def escuchar(self, voz):
        """Log-probability of each letter in each 20 ms step."""
        por_segundo = HZ // PASO
        total = 1 + (len(voz) - OIDO) // PASO
        lecturas = []
        with self.torch.inference_mode():
            for desde in range(0, total, VENTANA * por_segundo):
                hasta = min(total, desde + VENTANA * por_segundo)
                antes, despues = max(0, desde - MARGEN * por_segundo), min(total, hasta + MARGEN * por_segundo)
                muestras = self.torch.tensor(voz[antes * PASO:(despues - 1) * PASO + OIDO])
                lecturas.append(self.modelo(muestras[None])[0][0, desde - antes:hasta - antes])
        return self.torch.cat(lecturas).log_softmax(-1)[None]

    def situar(self, voz, tramo):
        """Sets the times of the words of a stretch. Returns False, without touching them, if it cannot be aligned."""
        letras, duenos = [], []
        for i, palabra in enumerate(tramo.palabras):
            conocidas = [self.numero[c] for c in re.sub(r"[-|]", "", palabra.texto.lower()) if c in self.numero]
            if conocidas:
                separador = [self.numero["|"]] if letras else []
                letras += separador + conocidas
                duenos += [None] * len(separador) + [i] * len(conocidas)
        sonido = voz[int(tramo.inicio * HZ):int(tramo.fin * HZ)]
        if not letras or len(sonido) < 2 * OIDO:
            return False
        try:
            camino, puntos = self.funciones.forced_align(self.escuchar(sonido), self.torch.tensor([letras], dtype=self.torch.int32))
        except RuntimeError:  # more letters than steps: it cannot have been said in that time
            return False
        lugares = self.funciones.merge_tokens(camino[0], puntos[0].exp())
        if len(lugares) != len(letras):
            return False
        for palabra in tramo.palabras:
            palabra.inicio = palabra.fin = None
        # A step is at the centre of what the model listens to, not at its beginning.
        segundos = lambda n: tramo.inicio + (n * PASO + OIDO / 2) / HZ
        for lugar, dueno in zip(lugares, duenos):
            if dueno is not None:
                palabra = tramo.palabras[dueno]
                palabra.inicio = segundos(lugar.start) if palabra.inicio is None else palabra.inicio
                palabra.fin = segundos(lugar.end)
        return True
