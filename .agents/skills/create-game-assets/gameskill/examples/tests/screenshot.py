#!/usr/bin/env python3
"""Compose a 640x360 screenshot of the example outputs. Pillow only."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

EXAMPLES = Path(__file__).resolve().parent.parent
OUT = EXAMPLES / "out"


def main() -> int:
    if not OUT.is_dir():
        subprocess.run([sys.executable, str(EXAMPLES / "make_assets.py")], check=True)

    target = Path(sys.argv[1]) if len(sys.argv) > 1 else EXAMPLES / "screenshot.png"
    canvas = Image.new("RGB", (640, 360), "#202124")
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()

    preview = OUT / "preview.png"
    if preview.is_file():
        with Image.open(preview) as sheet:
            fitted = sheet.convert("RGB")
            fitted.thumbnail((360, 200), Image.Resampling.NEAREST)
            canvas.paste(fitted, (12, 24))
        draw.text((12, 8), "preview sheet", fill="#ffffff", font=font)

    repeat = OUT / "moss-3x3.png"
    if repeat.is_file():
        with Image.open(repeat) as tile:
            fitted = tile.convert("RGB")
            fitted.thumbnail((160, 160), Image.Resampling.NEAREST)
            canvas.paste(fitted, (400, 24))
        draw.text((400, 8), "moss 3x3 repeat", fill="#ffffff", font=font)

    draw.text((12, 240), "QA legend:", fill="#ffffff", font=font)
    draw.text((12, 256), "PASS beetle-baked-bg rejected (fake alpha)", fill="#7fd67f", font=font)
    draw.text((12, 272), "PASS beetle-wrong-size rejected (60x64)", fill="#7fd67f", font=font)

    target.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(target)
    print("SCREENSHOT saved")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
