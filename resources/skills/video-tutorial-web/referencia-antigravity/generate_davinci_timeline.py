#!/usr/bin/env python3
"""
generate_davinci_timeline.py
Genera archivos de intercambio FCPXML (.fcpxml) y CMX3600 EDL (.edl)
para importar de forma directa e instantánea cualquier secuencia de video explicativo en DaVinci Resolve.
"""

import sys
import json
import subprocess
from pathlib import Path

def get_frames_and_fps(file_path: Path):
    cmd = [
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=r_frame_rate,nb_frames,duration",
        "-of", "json", str(file_path)
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    data = json.loads(res.stdout)
    stream = data["streams"][0]
    dur = float(stream.get("duration", 0))
    fps = 30
    if "/" in stream.get("r_frame_rate", "30/1"):
        num, den = stream["r_frame_rate"].split("/")
        fps = round(float(num) / float(den))
    frames = int(stream.get("nb_frames") or round(dur * fps))
    return frames, fps, dur

def frames_to_tc(frames: int, fps: int = 30) -> str:
    h = frames // (3600 * fps)
    rem = frames % (3600 * fps)
    m = rem // (60 * fps)
    rem = rem % (60 * fps)
    s = rem // fps
    f = rem % fps
    return f"{h:02d}:{m:02d}:{s:02d}:{f:02d}"

def main():
    if len(sys.argv) < 3:
        print("Uso: generate_davinci_timeline.py <scenes_rendered_dir> <output_dir>")
        sys.exit(1)

    scenes_dir = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)

    scene_files = sorted(list(scenes_dir.glob("scene_*_final.mp4")))
    if not scene_files:
        print("No se encontraron clips scene_*_final.mp4")
        sys.exit(1)

    fps = 30
    record_tc = 3600 * fps # 01:00:00:00

    # Build EDL
    edl_lines = ["TITLE: Video Explicativo Web", "FCM: NON-DROP FRAME", ""]
    current_rec = record_tc

    for i, sfile in enumerate(scene_files, 1):
        frames, _, _ = get_frames_and_fps(sfile)
        src_in = 0
        src_out = frames
        rec_in = current_rec
        rec_out = current_rec + frames

        edl_lines.append(f"{i:03d}  AX       V     C        {frames_to_tc(src_in, fps)} {frames_to_tc(src_out, fps)} {frames_to_tc(rec_in, fps)} {frames_to_tc(rec_out, fps)}")
        edl_lines.append(f"* FROM CLIP NAME: {sfile.name}")
        edl_lines.append("")
        current_rec = rec_out

    edl_path = out_dir / "timeline_explainer.edl"
    with open(edl_path, "w", encoding="utf-8") as f:
        f.write("\n".join(edl_lines))

    # Build FCPXML
    total_duration = current_rec - record_tc
    fcpxml_lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<!DOCTYPE fcpxml>',
        '<fcpxml version="1.9">',
        '  <resources>',
        f'    <format id="r1" frameDuration="1/{fps}s" width="1920" height="1080"/>'
    ]

    for i, sfile in enumerate(scene_files, 1):
        frames, _, _ = get_frames_and_fps(sfile)
        fcpxml_lines.append(f'    <asset id="r{i+1}" name="{sfile.name}" src="file://{sfile.resolve()}" duration="{frames}/{fps}s" format="r1" hasVideo="1" hasAudio="1"/>')

    fcpxml_lines.extend([
        '  </resources>',
        '  <library>',
        '    <event name="Video Explicativo Event">',
        '      <project name="Video Explicativo Master">',
        f'        <sequence format="r1" duration="{total_duration}/{fps}s">',
        '          <spine>'
    ])

    for i, sfile in enumerate(scene_files, 1):
        frames, _, _ = get_frames_and_fps(sfile)
        fcpxml_lines.append(f'            <asset-clip ref="r{i+1}" name="{sfile.name}" duration="{frames}/{fps}s" format="r1"/>')

    fcpxml_lines.extend([
        '          </spine>',
        '        </sequence>',
        '      </project>',
        '    </event>',
        '  </library>',
        '</fcpxml>'
    ])

    fcpxml_path = out_dir / "timeline_explainer.fcpxml"
    with open(fcpxml_path, "w", encoding="utf-8") as f:
        f.write("\n".join(fcpxml_lines))

    print(f"✅ DaVinci Timelines generadas en {out_dir}:")
    print(f"   - {edl_path.name}")
    print(f"   - {fcpxml_path.name}")
    print(f"   - Duración: {total_duration/fps:.2f}s")

if __name__ == "__main__":
    main()
