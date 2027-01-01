"""Speech models that TRAMA downloads, each pinned to one version.

The folder of a model carries its version, so changing the version here downloads the new one. Transcribing never
downloads anything: python-piezas.mjs asks for it beforehand and shows the progress.
"""
import hashlib
import os
import shutil
import urllib.request
from pathlib import Path


class Modelo:
    """`archivos` maps each file name to its exact size in bytes, which is how a complete download is recognised.

    `revisiones` hold the same files: an author can rewrite the history of a repository and one of them disappears.
    """

    def __init__(self, carpeta, archivos, repositorio=None, revisiones=(), url=None, sha256=None):
        self.nombre, self.archivos, self.repositorio, self.revisiones, self.url, self.sha256 = carpeta, archivos, repositorio, revisiones, url, sha256

    def carpeta(self, modelos):
        return Path(modelos) / self.nombre

    def listo(self, modelos):
        rutas = {self.carpeta(modelos) / nombre: tamano for nombre, tamano in self.archivos.items()}
        return all(ruta.is_file() and ruta.stat().st_size == tamano for ruta, tamano in rutas.items())

    def tamano(self):
        return sum(self.archivos.values())

    def en_disco(self, modelos):
        """Bytes on disk so far, partial files included. A damaged file being replaced also counts: it can exceed the size."""
        return sum(f.stat().st_size for f in self.carpeta(modelos).rglob("*") if f.is_file())

    def bajados(self, modelos):
        return min(self.tamano(), self.en_disco(modelos))

    def borrar_parciales(self, modelos):
        for parcial in self.carpeta(modelos).rglob("*.incomplete"):
            parcial.unlink(missing_ok=True)

    def bajar(self, modelos):
        destino = self.carpeta(modelos)
        destino.mkdir(parents=True, exist_ok=True)
        if self.repositorio:
            os.environ.update(HF_HUB_DISABLE_TELEMETRY="1", HF_HUB_DISABLE_SYMLINKS_WARNING="1")
            from huggingface_hub import snapshot_download
            from huggingface_hub.errors import RevisionNotFoundError

            for revision in self.revisiones:
                try:
                    snapshot_download(self.repositorio, revision=revision, allow_patterns=list(self.archivos), local_dir=destino)
                    break
                except RevisionNotFoundError as error:
                    falta = error
            else:
                raise falta
            if not self.listo(modelos):
                raise ValueError(f"{self.nombre} llegó incompleto: vuelve a intentarlo.")
            return
        [nombre] = self.archivos
        parcial = destino / f"{nombre}.partial"
        with urllib.request.urlopen(self.url, timeout=60) as origen, parcial.open("wb") as copia:
            shutil.copyfileobj(origen, copia, 1 << 20)
        with parcial.open("rb") as copia:
            if hashlib.file_digest(copia, "sha256").hexdigest() != self.sha256:
                parcial.unlink()
                raise ValueError(f"{nombre} llegó dañado: vuelve a intentarlo.")
        parcial.replace(destino / nombre)


MODELOS = {
    # Transcribes without a graphics card. CC BY 4.0.
    "parakeet": Modelo(
        # The folder keeps the name of the first version pinned, removed by its author in December 2026: same files.
        "parakeet-tdt-0.6b-v3-8f23f0c0", repositorio="istupakov/parakeet-tdt-0.6b-v3-onnx",
        revisiones=("96a516af41686ac16739edcdf3f3292d8cab5789", "58ad42ca7cd6be27495249391ac7ad53db30d16e"),
        archivos={"config.json": 97, "vocab.txt": 93939, "decoder_joint-model.int8.onnx": 18202004, "encoder-model.int8.onnx": 652183999},
    ),
    # Transcribes with an NVIDIA card, or when a style asks for it. MIT.
    "whisper": Modelo(
        "whisper-large-v3-turbo-0a363e91", repositorio="mobiuslabsgmbh/faster-whisper-large-v3-turbo", revisiones=("0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf",),
        archivos={"config.json": 2263, "preprocessor_config.json": 340, "vocabulary.json": 1068114, "tokenizer.json": 2710337, "model.bin": 1617884929},
    ),
    # Places each Spanish word in time. CC BY-NC 4.0: not for commercial use.
    "voxpopuli-es": Modelo(
        "voxpopuli-es", url="https://download.pytorch.org/torchaudio/models/wav2vec2_voxpopuli_base_10k_asr_es.pt",
        sha256="272a92b156b78e697e6c7cf7c64f274250a36d0047440e27a895a377d3af818f", archivos={"wav2vec2_voxpopuli_base_10k_asr_es.pt": 377686809},
    ),
}
