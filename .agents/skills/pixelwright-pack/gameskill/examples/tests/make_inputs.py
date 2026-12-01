"""Our own inputs for the pixelwright checks (no third-party art).

Writes into out/in/:
- moth_native.png  the 32x32 Lantern Moth we drew in code (the truth)
- render.png       the same moth as an "AI render": x5 upscale, offset (3, 2),
                   soft edges, colour noise and a flat backdrop
- painted.png      a smooth painted gradient blob (not pixel art)
- lantern_post.png a 24x40 pixel-art lantern post, transparent background
- recipe.json      the make recipe for the render
- brief.json       the animate brief for the lantern post
"""
import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

IN = Path(__file__).resolve().parent.parent / "out" / "in"
IN.mkdir(parents=True, exist_ok=True)

INK = (29, 43, 83)
WING = (131, 118, 156)
WING_DARK = (95, 87, 79)
BODY = (171, 82, 54)
GLOW = (255, 236, 39)
GLOW_HOT = (255, 241, 232)
BG = (96, 200, 72)


def moth():
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([(15, 10), (3, 4), (1, 14), (8, 20), (15, 17)], fill=WING, outline=INK)
    d.polygon([(16, 10), (28, 4), (30, 14), (23, 20), (16, 17)], fill=WING, outline=INK)
    d.polygon([(14, 17), (6, 22), (9, 27), (14, 22)], fill=WING_DARK, outline=INK)
    d.polygon([(17, 17), (25, 22), (22, 27), (17, 22)], fill=WING_DARK, outline=INK)
    d.rectangle([14, 8, 17, 23], fill=BODY, outline=INK)
    d.line([(14, 8), (11, 3)], fill=INK)
    d.line([(17, 8), (20, 3)], fill=INK)
    d.ellipse([12, 24, 19, 30], fill=GLOW, outline=INK)
    d.point([(15, 26), (16, 26), (15, 27)], fill=GLOW_HOT)
    return im


def render(native, scale=5, off=(3, 2)):
    w, h = native.size
    big = native.resize((w * scale, h * scale), Image.NEAREST)
    canvas = Image.new("RGBA", (w * scale + 7, h * scale + 6), BG + (255,))
    canvas.alpha_composite(big, off)
    rgb = canvas.convert("RGB").filter(ImageFilter.GaussianBlur(0.7))
    rnd = random.Random(7)
    px = rgb.load()
    for y in range(rgb.height):
        for x in range(rgb.width):
            r, g, b = px[x, y]
            n = rnd.randint(-6, 6)
            px[x, y] = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)))
    return rgb


def painted():
    im = Image.new("RGB", (160, 160), (240, 240, 240))
    px = im.load()
    for y in range(160):
        for x in range(160):
            d = ((x - 80) ** 2 + (y - 80) ** 2) ** 0.5
            t = max(0.0, 1 - d / 70)
            px[x, y] = (int(240 - 90 * t + x * 0.1), int(240 - 40 * t), int(240 - 160 * t + y * 0.1))
    return im.filter(ImageFilter.GaussianBlur(3))


def lantern_post():
    im = Image.new("RGBA", (24, 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([11, 12, 12, 37], fill=(95, 87, 79, 255))          # post
    d.rectangle([7, 37, 16, 39], fill=(29, 43, 83, 255))           # foot
    d.rectangle([12, 6, 19, 7], fill=(95, 87, 79, 255))            # arm
    d.rectangle([15, 8, 20, 15], fill=(29, 43, 83, 255))           # lamp frame
    d.rectangle([16, 9, 19, 14], fill=(255, 163, 0, 255))          # lamp glass (warm)
    d.point([(17, 10), (18, 11)], fill=(255, 236, 39, 255))
    return im


def main():
    native = moth()
    native.save(IN / "moth_native.png")
    render(native).save(IN / "render.png")
    painted().save(IN / "painted.png")
    lantern_post().save(IN / "lantern_post.png")
    (IN / "recipe.json").write_text(json.dumps({
        "id": "lantern-moth", "input": "render.png", "palette": "pico-8",
        "background": {"colour": "auto", "holes": 1},
        "clean": {"orphans": True},
        "crop": {"pad": 0, "size": "32x32", "anchor": "center"},
        "budget": 16}, indent=1))
    (IN / "brief.json").write_text(json.dumps({
        "id": "lantern-post", "still": "lantern_post.png",
        "motion": "Use: the lantern flares bright when a moth lands, then settles.",
        "extraColours": [[255, 241, 232]],
        "regions": {"lamp": {"rects": [[16, 9, 20, 15]], "select": "warm"}},
        "animations": {"use": {"frames": 8, "fps": 12, "focal": "lamp", "tracks": [
            {"effect": "pulse", "region": "lamp", "hot": [255, 241, 232],
             "curve": [0, 0.6, 1, 1, 0.7, 0.4, 0.2, 0]}]}}}, indent=1))
    print("INPUTS", IN)


if __name__ == "__main__":
    main()
