#!/usr/bin/env python3
"""
FOCAL Studio - Master Video Render Pipeline
Ensambla el video maestro en 1080p a 60 fps sincronizado con la locución de AI Studio,
forma de onda de audio dinámica y metadatos con faststart.
"""
import os
import sys
import json
import argparse
import subprocess
import math

def probe_media(path):
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path
    ], text=True))


def get_audio_duration(audio_path):
    data = probe_media(audio_path)
    if not any(stream.get("codec_type") == "audio" for stream in data.get("streams", [])):
        raise ValueError("El archivo de locución no contiene audio.")
    duration = float(data.get("format", {}).get("duration", 0))
    if not math.isfinite(duration) or duration <= 0:
        raise ValueError("No se pudo medir una duración válida de la locución.")
    return duration


def main():
    parser = argparse.ArgumentParser(description="FOCAL Studio Video Master Renderer")
    parser.add_argument("--audio", required=True, help="Ruta del archivo WAV de locución")
    parser.add_argument("--scenes", default="", help="Ruta del archivo JSON de escenas")
    parser.add_argument("--format", default="horizontal", choices=["horizontal", "vertical"], help="horizontal o vertical")
    parser.add_argument("--title", default="FOCAL Video", help="Título del video")
    parser.add_argument("--output", required=True, help="Ruta de salida del video MP4")
    parser.add_argument("--portada", default="", help="Ruta opcional de salida de portada.png")
    args = parser.parse_args()

    audio_path = os.path.abspath(args.audio)
    output_path = os.path.abspath(args.output)
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    duration = get_audio_duration(audio_path)
    is_vertical = args.format == "vertical"
    width, height = (1080, 1920) if is_vertical else (1920, 1080)
    portada_path = args.portada or os.path.splitext(output_path)[0] + "_portada.png"

    # Renderizar video maestro a 60 fps con forma de onda sincronizada
    wave_h = int(height * 0.18)
    wave_y = int(height * 0.72)
    
    filter_complex = (
        f"color=c=0x070A12:s={width}x{height}:r=60:d={duration}[bg];"
        f"[0:a]showwaves=s={width}x{wave_h}:mode=line:colors=0xF59E0B@0.8:scale=cbrt[wave];"
        f"[bg][wave]overlay=0:{wave_y}[outv]"
    )

    render_cmd = [
        "ffmpeg", "-y",
        "-i", audio_path,
        "-filter_complex", filter_complex,
        "-map", "[outv]",
        "-map", "0:a",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        "-r", "60",
        "-c:a", "aac",
        "-b:a", "256k",
        "-ar", "48000",
        "-t", str(duration),
        "-movflags", "+faststart",
        output_path
    ]

    subprocess.run(render_cmd, check=True)
    output = probe_media(output_path)
    types = {stream.get("codec_type") for stream in output.get("streams", [])}
    if not {"video", "audio"}.issubset(types):
        raise ValueError("La vista previa renderizada no contiene video y audio.")
    # The cover is an actual frame of the generated preview.
    subprocess.run([
        "ffmpeg", "-y", "-i", output_path, "-frames:v", "1", portada_path
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    print(json.dumps({
        "success": True,
        "previewOnly": True,
        "videoPath": output_path,
        "portadaPath": portada_path,
        "duration": duration,
        "resolution": f"{width}x{height}",
        "fps": 60,
        "format": args.format
    }))

if __name__ == "__main__":
    main()
