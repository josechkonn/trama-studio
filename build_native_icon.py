import os
import math
import subprocess
from PIL import Image, ImageDraw, ImageFilter

def build_apple_macos_icon():
    canvas_size = 1024
    
    # 1. Superellipse Squircle mask at 2048 for supersampled sharpness
    hires_size = 2048
    cx = hires_size // 2
    cy = hires_size // 2 - 24  # slight top bias for bottom shadow
    rx = 824  # Apple squircle radius (824 diameter out of 1024 -> 1648 on 2048)
    ry = 824
    n = 4.4   # Exact Apple continuous curvature exponent

    # Generate squircle mask on hires
    mask = Image.new('L', (hires_size, hires_size), 0)
    for y in range(hires_size):
        dy = abs(y - cy) / ry
        if dy > 1.0:
            continue
        # dy^n + dx^n <= 1 => dx <= (1 - dy^n)^(1/n)
        rem = 1.0 - (dy ** n)
        if rem <= 0:
            continue
        max_dx = (rem ** (1.0 / n)) * rx
        x_min = max(0, int(cx - max_dx))
        x_max = min(hires_size - 1, int(cx + max_dx))
        for x in range(x_min, x_max + 1):
            mask.putpixel((x, y), 255)
            
    # Resize mask to 1024
    mask1024 = mask.resize((canvas_size, canvas_size), Image.Resampling.LANCZOS)
    
    # 2. Draw Soft Drop Shadow
    shadow_mask = mask1024.filter(ImageFilter.GaussianBlur(18))
    shadow_img = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
    for y in range(canvas_size):
        for x in range(canvas_size):
            a = shadow_mask.getpixel((x, y))
            if a > 0:
                shadow_img.putpixel((x, y), (0, 0, 0, int(a * 0.38)))
    # Shift shadow down by 14px
    shifted_shadow = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
    shifted_shadow.paste(shadow_img, (0, 14))

    # 3. Create the Main Body Canvas (1024x1024)
    body = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(body)
    
    # Gradient Obsidian fill inside the squircle
    grad_img = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
    for y in range(canvas_size):
        t = y / float(canvas_size)
        r = int(18 * (1 - t) + 7 * t)
        g = int(24 * (1 - t) + 10 * t)
        b = int(38 * (1 - t) + 18 * t)
        for x in range(canvas_size):
            grad_img.putpixel((x, y), (r, g, b, 255))
            
    body.paste(grad_img, (0, 0), mask1024)
    
    # Draw Amber Aperture Elements on Body
    body_draw = ImageDraw.Draw(body)
    bcx, bcy = 512, 512 - 12
    
    # Outer focus ring (concentric circle)
    r_focus = 270
    body_draw.ellipse(
        [bcx - r_focus, bcy - r_focus, bcx + r_focus, bcy + r_focus],
        outline=(245, 158, 11, 100),
        width=3
    )
    
    # 6 Aperture Blades (Iris)
    r_blade_in = 110
    r_blade_out = 265
    for i in range(6):
        ang = i * (math.pi / 3)
        x1 = bcx + math.cos(ang) * r_blade_in
        y1 = bcy + math.sin(ang) * r_blade_in
        x2 = bcx + math.cos(ang + 0.88) * r_blade_out
        y2 = bcy + math.sin(ang + 0.88) * r_blade_out
        body_draw.line([x1, y1, x2, y2], fill=(251, 191, 36, 230), width=6)
        
    # Lens Golden Amber Ring
    r_ring = 85
    body_draw.ellipse(
        [bcx - r_ring, bcy - r_ring, bcx + r_ring, bcy + r_ring],
        fill=(245, 158, 11, 255),
        outline=(217, 119, 6, 255),
        width=4
    )
    
    # Obsidian Pupil
    r_pupil = 46
    body_draw.ellipse(
        [bcx - r_pupil, bcy - r_pupil, bcx + r_pupil, bcy + r_pupil],
        fill=(11, 15, 25, 255)
    )
    
    # Catchlight reflection in lens
    body_draw.ellipse(
        [bcx + 12, bcy - 22, bcx + 28, bcy - 6],
        fill=(254, 240, 138, 200)
    )
    
    # Subtle inner amber border around the squircle
    # We can outline the mask edge
    inner_stroke = mask1024.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(1.2))
    stroke_layer = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
    for y in range(canvas_size):
        for x in range(canvas_size):
            edge_val = inner_stroke.getpixel((x, y))
            if edge_val > 25 and mask1024.getpixel((x, y)) > 128:
                alpha = min(220, edge_val * 2)
                stroke_layer.putpixel((x, y), (245, 158, 11, alpha))
                
    body = Image.alpha_composite(body, stroke_layer)
    
    # 4. Composite Shadow + Body for master 1024x1024 icon
    final1024 = Image.alpha_composite(shifted_shadow, body)
    
    # 5. Create full iconset
    iconset_dir = "/Users/josechacon/.gemini/antigravity/scratch/focal-studio/build/icon.iconset"
    os.makedirs(iconset_dir, exist_ok=True)
    
    # Save standard sizes
    # For small sizes (16, 32, 64), make squircle fill edge-to-edge so macOS never applies document frame!
    def make_small_icon(px):
        img = Image.new('RGBA', (px, px), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        # Full bleed squircle / rounded rect with minimal 0-1px padding
        rad = max(2, int(px * 0.22))
        pad = 0 if px <= 32 else 1
        d.rounded_rectangle([pad, pad, px - 1 - pad, px - 1 - pad], radius=rad, fill=(11, 15, 25, 255), outline=(245, 158, 11, 230), width=max(1, int(px * 0.05)))
        # Center aperture dot
        c = px // 2
        cr = max(2, int(px * 0.22))
        d.ellipse([c - cr, c - cr, c + cr, c + cr], fill=(245, 158, 11, 255))
        pr = max(1, int(px * 0.11))
        d.ellipse([c - pr, c - pr, c + pr, c + pr], fill=(11, 15, 25, 255))
        return img
        
    icon_map = {
        "icon_16x16.png": make_small_icon(16),
        "icon_16x16@2x.png": make_small_icon(32),
        "icon_32x32.png": make_small_icon(32),
        "icon_32x32@2x.png": make_small_icon(64),
        "icon_128x128.png": final1024.resize((128, 128), Image.Resampling.LANCZOS),
        "icon_128x128@2x.png": final1024.resize((256, 256), Image.Resampling.LANCZOS),
        "icon_256x256.png": final1024.resize((256, 256), Image.Resampling.LANCZOS),
        "icon_256x256@2x.png": final1024.resize((512, 512), Image.Resampling.LANCZOS),
        "icon_512x512.png": final1024.resize((512, 512), Image.Resampling.LANCZOS),
        "icon_512x512@2x.png": final1024
    }
    
    for filename, img in icon_map.items():
        img.save(os.path.join(iconset_dir, filename), "PNG")
        
    # Also save build/icon.png and public/focal-icon.png
    final1024.save("/Users/josechacon/.gemini/antigravity/scratch/focal-studio/build/icon.png", "PNG")
    final1024.save("/Users/josechacon/.gemini/antigravity/scratch/focal-studio/public/focal-icon.png", "PNG")
    
    icns_path = "/Users/josechacon/.gemini/antigravity/scratch/focal-studio/build/icon.icns"
    subprocess.run(["iconutil", "-c", "icns", iconset_dir, "-o", icns_path], check=True)
    print("Successfully built compliant macOS Big Sur / Sonoma icon.icns!")

if __name__ == "__main__":
    build_apple_macos_icon()
