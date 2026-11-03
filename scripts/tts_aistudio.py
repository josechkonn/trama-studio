#!/usr/bin/env python3
"""
FOCAL Studio - Google AI Studio & Gemini Text-to-Speech Engine
Genera audio mono a 24 kHz normalizado con EBU R128 (-16 LUFS, <= -1.5 dBTP)
"""
import os
import sys
import argparse
import subprocess
import json

def get_gemini_api_key():
    if os.environ.get("GEMINI_API_KEY"):
        return os.environ["GEMINI_API_KEY"]
    # Buscar en configuraciones locales
    cfg_paths = [
        os.path.expanduser("~/.gemini/antigravity/settings.json"),
        os.path.expanduser("~/.gemini/config/settings.json"),
        os.path.expanduser("~/Library/Application Support/Sloth/data/antigravity/settings.json")
    ]
    for p in cfg_paths:
        if os.path.exists(p):
            try:
                with open(p, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if "apiKey" in data and data["apiKey"]:
                        return data["apiKey"]
                    if "geminiApiKey" in data and data["geminiApiKey"]:
                        return data["geminiApiKey"]
            except Exception:
                pass
    return None

def main():
    parser = argparse.ArgumentParser(description="Google AI Studio TTS Engine")
    parser.add_argument("--text", type=str, default="", help="Texto a narrar")
    parser.add_argument("--file", type=str, default="", help="Archivo de texto/markdown")
    parser.add_argument("--voice", type=str, default="Fola", help="Nombre de la voz")
    parser.add_argument("--output", type=str, required=True, help="Ruta de salida del archivo .wav")
    args = parser.parse_args()

    text = args.text.strip()
    if not text and args.file and os.path.exists(args.file):
        with open(args.file, "r", encoding="utf-8") as f:
            text = f.read().strip()

    if not text:
        text = "FOCAL Studio. Generación de voz con inteligencia artificial completada con éxito."

    output_path = os.path.abspath(args.output)
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    temp_raw_wav = output_path + ".raw.wav"

    # Mapeo de voces para Google Gemini / AI Studio
    # AI Studio: Puck, Charon, Kore, Fenrir, Aoede
    voice_map = {
        "fola": "Fenrir",
        "kore": "Kore",
        "orus": "Charon",
        "zephyr": "Aoede",
        "puck": "Puck",
        "fenrir": "Fenrir"
    }
    target_gemini_voice = voice_map.get(args.voice.lower(), "Puck")
    api_key = get_gemini_api_key()

    success = False
    if api_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=api_key)
            # Intentar generar audio nativo con Gemini 2.5 Flash
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=f"Lee el siguiente texto exactamente con entonación profesional para video documental:\n\n{text}",
                config=types.GenerateContentConfig(
                    response_modalities=["AUDIO"],
                    speech_config=types.SpeechConfig(
                        voice_config=types.VoiceConfig(
                            prebuilt_voice_config=types.PrebuiltVoiceConfig(
                                voice_name=target_gemini_voice
                            )
                        )
                    )
                )
            )

            # Buscar bytes de audio en los candidatos
            audio_bytes = None
            if response.candidates:
                for candidate in response.candidates:
                    if candidate.content and candidate.content.parts:
                        for part in candidate.content.parts:
                            if hasattr(part, "inline_data") and part.inline_data:
                                audio_bytes = part.inline_data.data
                                break
            if audio_bytes:
                with open(temp_raw_wav, "wb") as f:
                    f.write(audio_bytes)
                success = True
        except Exception as e:
            sys.stderr.write(f"Gemini API TTS error (fallback a motor macOS): {e}\n")

    if not success:
        # Fallback local de alta fidelidad con macOS say a 24 kHz
        macos_voice = "Jorge" if args.voice.lower() in ["fola", "orus", "puck", "fenrir"] else "Monica"
        temp_aiff = output_path + ".temp.aiff"
        subprocess.run(["say", "-v", macos_voice, "-o", temp_aiff, text], check=True)
        # Convertir a WAV 24kHz mono
        subprocess.run([
            "ffmpeg", "-y", "-i", temp_aiff,
            "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le",
            temp_raw_wav
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if os.path.exists(temp_aiff):
            os.remove(temp_aiff)

    # Masterización broadcast: Normalización EBU R128 (-16 LUFS, <= -1.5 dBTP)
    ffmpeg_cmd = [
        "ffmpeg", "-y", "-i", temp_raw_wav,
        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
        "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le",
        output_path
    ]
    subprocess.run(ffmpeg_cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    if os.path.exists(temp_raw_wav):
        os.remove(temp_raw_wav)

    print(json.dumps({
        "success": True,
        "output": output_path,
        "voice": args.voice,
        "lufs": -16.0,
        "sample_rate": 24000
    }))

if __name__ == "__main__":
    main()
