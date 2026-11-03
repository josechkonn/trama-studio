import os
import math
from PIL import Image, ImageDraw, ImageFilter

size = 1024
img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
draw = ImageDraw.Draw(img)

# Squircle Apple style background
# Dark obsidian metallic gradient
bg_box = [64, 64, size - 64, size - 64]
radius = 210

# Draw squircle base
draw.rounded_rectangle(bg_box, radius=radius, fill=(11, 15, 25, 255), outline=(245, 158, 11, 180), width=6)

# Inner soft ambient amber ring
cx, cy = size // 2, size // 2
aperture_r = 260

# Draw glowing concentric rings
draw.ellipse([cx - aperture_r - 20, cy - aperture_r - 20, cx + aperture_r + 20, cy + aperture_r + 20], outline=(245, 158, 11, 60), width=4)
draw.ellipse([cx - aperture_r, cy - aperture_r, cx + aperture_r, cy + aperture_r], outline=(245, 158, 11, 230), width=12)

# Central aperture iris blades (6 blades)
blades = 6
for i in range(blades):
    angle = i * (2 * math.pi / blades)
    x1 = cx + math.cos(angle) * 110
    y1 = cy + math.sin(angle) * 110
    x2 = cx + math.cos(angle + 0.9) * aperture_r
    y2 = cy + math.sin(angle + 0.9) * aperture_r
    draw.line([x1, y1, x2, y2], fill=(251, 191, 36, 220), width=8)

# Center core glow
core_r = 75
draw.ellipse([cx - core_r, cy - core_r, cx + core_r, cy + core_r], fill=(245, 158, 11, 240), outline=(255, 255, 255, 255), width=6)

# Inner iris center
draw.ellipse([cx - 30, cy - 30, cx + 30, cy + 30], fill=(255, 255, 255, 255))

os.makedirs("build", exist_ok=True)
img.save("build/icon.png", "PNG")
print("Saved build/icon.png")
