import sys
import os
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from shader_tests import (
    extract_glsl_blocks,
    identify_blocks,
    render,
    solid_tex,
    gradient_tex,
    checker_tex,
)


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else "../screenshot.png"
    blocks = extract_glsl_blocks()
    found = identify_blocks(blocks)

    size = (128, 128)
    white = solid_tex((255, 255, 255, 255), size=size)
    grey = solid_tex((200, 200, 200, 255), size=size)
    colour = solid_tex((200, 100, 50, 255), size=size)
    noise = gradient_tex()
    noise128 = np.zeros((128, 128, 4), dtype=np.uint8)
    for c in range(128):
        v = round(c / 127 * 255)
        noise128[:, c] = (v, v, v, 255)

    scroll_tex = np.zeros((128, 128, 4), dtype=np.uint8)
    for c in range(128):
        scroll_tex[:, c] = (c * 2, 0, 0, 255)

    outline_tex = np.zeros((128, 128, 4), dtype=np.uint8)
    outline_tex[48:80, 48:80] = (255, 255, 255, 255)

    images = []

    # tint
    images.append(render(found["tint"], uniforms={"tint": (1.0, 0.5, 0.0, 1.0)}, textures={"tex": colour}, size=size))

    # scroll
    images.append(render(found["scroll"], uniforms={"scroll_speed": (0.25, 0.0), "time": 1.0}, textures={"tex": scroll_tex}, size=size))

    # dissolve over checker
    checker = checker_tex()
    checker128 = np.zeros((128, 128, 4), dtype=np.uint8)
    for r in range(128):
        for c in range(128):
            v = 255 if ((r // 16) + (c // 16)) % 2 == 0 else 0
            checker128[r, c] = (v, v, v, 255)
    diss = render(
        found["dissolve"],
        uniforms={"amount": 0.5, "edge": 0.05, "edge_color": (1.0, 0.0, 0.0, 1.0)},
        textures={"tex": white, "noise_tex": noise128},
        size=size,
    )
    alpha = diss[:, :, 3:4].astype(np.float32) / 255.0
    comp = (diss[:, :, :3].astype(np.float32) * alpha + checker128[:, :, :3].astype(np.float32) * (1 - alpha)).astype(np.uint8)
    comp = np.dstack([comp, np.full((128, 128), 255, dtype=np.uint8)])
    images.append(comp)

    # fresnel
    images.append(render(found["fresnel"], uniforms={"power": 3.0, "rim_color": (1.0, 1.0, 1.0)}, textures={"tex": white}, size=size))

    # outline
    images.append(render(
        found["outline"],
        uniforms={"texel_size": (1.0 / 128, 1.0 / 128), "outline_color": (0.0, 1.0, 0.0, 1.0)},
        textures={"tex": outline_tex},
        size=size,
    ))

    # vignette
    images.append(render(found["vignette"], uniforms={"strength": 0.6, "radius": 0.75}, textures={"screen_tex": grey}, size=size))

    # grade
    images.append(render(found["grade"], uniforms={"brightness": 0.0, "contrast": 1.0, "saturation": 1.0}, textures={"screen_tex": colour}, size=size))

    labels = ["tint", "scroll", "dissolve", "fresnel", "outline", "vignette", "grade"]

    canvas_w = 960
    canvas_h = 200
    canvas = Image.new("RGB", (canvas_w, canvas_h), (40, 40, 40))
    draw = ImageDraw.Draw(canvas)

    cell_w = 128
    cell_h = 128
    label_h = 20
    gap = (canvas_w - 7 * cell_w) // 8

    for i, (img, label) in enumerate(zip(images, labels)):
        x = gap + i * (cell_w + gap)
        y = (canvas_h - cell_h - label_h) // 2
        pil_img = Image.fromarray(img[:, :, :3], "RGB")
        canvas.paste(pil_img, (x, y))
        bbox = draw.textbbox((0, 0), label)
        tw = bbox[2] - bbox[0]
        draw.text((x + (cell_w - tw) // 2, y + cell_h + 2), label, fill=(255, 255, 255))

    canvas.save(out_path)
    print(f"Saved {out_path}")


if __name__ == "__main__":
    main()
