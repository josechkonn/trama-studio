import os
import math
import subprocess
from PIL import Image, ImageDraw

def create_focal_icon_png(target_path="build/icon.png"):
    # Render at 4x for extreme antialiasing quality, then downscale with Lanczos
    size = 1024
    scale = 4
    s = size * scale
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # Apple squircle bounds (~84% of canvas with ~21% radius)
    margin = int(s * 0.08)
    radius = int(s * 0.20)
    box = [margin, margin, s - margin, s - margin]
    
    # Deep obsidian glass body with warm amber border (NO white borders!)
    draw.rounded_rectangle(
        box, 
        radius=radius, 
        fill=(11, 15, 25, 255), 
        outline=(245, 158, 11, 160), 
        width=max(1, int(4.5 * scale))
    )
    
    # Inner ambient amber aperture rings
    cx, cy = s // 2, s // 2
    r_outer = int(s * 0.28)
    r_inner = int(s * 0.12)
    
    draw.ellipse(
        [cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer], 
        outline=(245, 158, 11, 110), 
        width=max(1, int(3 * scale))
    )
    
    # 6 Aperture blades in amber / gold
    for i in range(6):
        ang = i * (math.pi / 3)
        x1 = cx + math.cos(ang) * r_inner
        y1 = cy + math.sin(ang) * r_inner
        x2 = cx + math.cos(ang + 0.85) * r_outer
        y2 = cy + math.sin(ang + 0.85) * r_outer
        draw.line([x1, y1, x2, y2], fill=(251, 191, 36, 220), width=max(1, int(4 * scale)))
    
    # Core lens iris
    core_r = int(s * 0.085)
    draw.ellipse(
        [cx - core_r, cy - core_r, cx + core_r, cy + core_r], 
        fill=(245, 158, 11, 240), 
        outline=(217, 119, 6, 255), 
        width=max(1, int(2.5 * scale))
    )
    
    # Pupil
    pupil_r = int(s * 0.04)
    draw.ellipse(
        [cx - pupil_r, cy - pupil_r, cx + pupil_r, cy + pupil_r], 
        fill=(11, 15, 25, 255)
    )
    
    # Clean downsample to 1024x1024
    res = img.resize((size, size), Image.Resampling.LANCZOS)
    
    os.makedirs(os.path.dirname(target_path), exist_ok=True)
    res.save(target_path, "PNG")
    print(f"Saved clean icon to {target_path}")
    return res

if __name__ == "__main__":
    icon = create_focal_icon_png("build/icon.png")
    # Also save to public for web
    create_focal_icon_png("public/focal-icon.png")
    
    # Create complete iconset
    iconset_dir = "build/icon.iconset"
    os.makedirs(iconset_dir, exist_ok=True)
    
    sizes = [
        (16, "icon_16x16.png"),
        (32, "icon_16x16@2x.png"),
        (32, "icon_32x32.png"),
        (64, "icon_32x32@2x.png"),
        (128, "icon_128x128.png"),
        (256, "icon_128x128@2x.png"),
        (256, "icon_256x256.png"),
        (512, "icon_256x256@2x.png"),
        (512, "icon_512x512.png"),
        (1024, "icon_512x512@2x.png"),
    ]
    
    for px, name in sizes:
        resized = icon.resize((px, px), Image.Resampling.LANCZOS)
        resized.save(os.path.join(iconset_dir, name), "PNG")
        
    subprocess.run(["iconutil", "-c", "icns", iconset_dir, "-o", "build/icon.icns"], check=True)
    print("Successfully built build/icon.icns without white borders!")
