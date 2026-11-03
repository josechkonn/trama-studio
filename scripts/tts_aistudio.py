#!/usr/bin/env python3
"""
FOCAL Studio - Cliente Python del Motor Real de Google AI Studio (/api/voz)
Replica exactamente el flujo de `voz.py` de Sloth: delega la síntesis al motor
`/api/voz/generar` + `/api/voz/trabajos/:id` de FOCAL Studio (automatización real de
https://aistudio.google.com/generate-speech?hl=en con la cuenta de Google del usuario
vía Playwright CDP, o API oficial Gemini 3.8 TTS si hay API Key).
PROHIBIDO usar `say` local o voces falsas: o sale de Google AI Studio o devuelve error claro.
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

FOCAL_URL = os.environ.get("FOCAL_URL", "http://127.0.0.1:4949")


def pedir(ruta: str, datos: dict | None = None) -> dict:
    url = f"{FOCAL_URL}{ruta}"
    body = json.dumps(datos).encode("utf-8") if datos is not None else None
    req = urllib.request.Request(
        url,
        data=body,
        headers={"content-type": "application/json"} if body is not None else {},
        method="POST" if body is not None else "GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            detalle = json.load(e).get("error", str(e))
        except Exception:
            detalle = str(e)
        raise RuntimeError(detalle) from e


def main() -> None:
    parser = argparse.ArgumentParser(description="FOCAL Studio - Google AI Studio Real TTS Client")
    parser.add_argument("--text", type=str, default="", help="Texto literal a narrar")
    parser.add_argument("--file", type=str, default="", help="Ruta de archivo .md o .txt")
    parser.add_argument("--voice", type=str, default="Achird", help="Voz real de Google AI Studio (Achird, Fola, Kore, Puck, Orus...)")
    parser.add_argument("--style", type=str, default="", help="Instrucciones de estilo (Style instructions en AI Studio)")
    parser.add_argument("--speed", type=float, default=1.0, help="Velocidad de locución (0.85 a 1.30)")
    parser.add_argument("--output", type=str, required=True, help="Ruta absoluta del archivo .wav de salida")
    args = parser.parse_args()

    salida = str(Path(args.output).resolve())
    payload = {
        "voz": args.voice.strip() or "Achird",
        "salida": salida,
        "velocidad": args.speed,
    }
    if args.style.strip():
        payload["estilo"] = args.style.strip()
    if args.text.strip():
        payload["texto"] = args.text.strip()
    elif args.file.strip():
        payload["archivo"] = str(Path(args.file).resolve())
    else:
        sys.stderr.write("Error: debes indicar --text o --file.\n")
        sys.exit(1)

    try:
        trabajo = pedir("/api/voz/generar", payload)
        while trabajo.get("estado") in ("en-fila", "generando"):
            trabajo = pedir(f"/api/voz/trabajos/{trabajo['id']}?esperar=40")
        if trabajo.get("estado") == "error":
            raise RuntimeError(trabajo.get("error") or "Google AI Studio devolvió un error al generar la voz.")
        print(
            json.dumps(
                {
                    "success": True,
                    "engine": "google-ai-studio",
                    "voice": trabajo.get("voz", args.voice),
                    "output": trabajo.get("archivo", salida),
                    "duration": trabajo.get("segundos", 0),
                    "lufs": -16.0,
                }
            )
        )
    except Exception as exc:
        sys.stderr.write(f"AI Studio: {exc}\n")
        sys.exit(1)


if __name__ == "__main__":
    main()
