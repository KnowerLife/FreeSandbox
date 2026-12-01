#!/usr/bin/env python3
"""Build the original "Moss Beetle" example asset family with Pillow only.

Deterministic: all randomness comes from random.Random(seed). No network, no
image-generation tool. Produces good assets plus two deliberately bad files so
the QA gates in tests/run_tests.py have something to reject.
"""

from __future__ import annotations

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent / "out"
SEED = 20240607
CREATED_AT = "2024-06-07T00:00:00Z"

# Six-colour palette (index 0 is the 1px dark outline).
PALETTE = [
    (26, 30, 24),      # 0 outline / darkest
    (58, 92, 44),      # 1 shell dark green
    (104, 150, 66),    # 2 shell mid green
    (168, 200, 96),    # 3 shell highlight
    (120, 96, 60),     # 4 legs / underside brown
    (214, 226, 190),   # 5 eye / moss speck light
]
OUTLINE = PALETTE[0]


def beetle_frame(rng: random.Random, phase: int) -> Image.Image:
    """Side-view beetle, 64x64, feet on row 63, 1px outline, 6 colours."""
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Body: an oval shell sitting above the legs.
    body = (14, 20, 50, 52)
    draw.ellipse(body, fill=PALETTE[2], outline=OUTLINE)
    # Shell highlight band.
    draw.ellipse((20, 24, 44, 40), fill=PALETTE[3])
    # Head bump on the right (facing right).
    draw.ellipse((46, 30, 58, 46), fill=PALETTE[1], outline=OUTLINE)
    # Eye.
    draw.rectangle((52, 34, 54, 36), fill=PALETTE[5])
    # Moss speckles on the shell.
    for _ in range(6):
        x = rng.randint(20, 44)
        y = rng.randint(24, 44)
        draw.point((x, y), fill=PALETTE[1])

    # Legs: three per side, phase shifts the swing for a walk cycle.
    swing = [0, 2, 4, 2][phase % 4]
    for i, base_x in enumerate((22, 32, 42)):
        offset = (swing if i % 2 == 0 else -swing)
        top = (base_x, 50)
        foot = (base_x + offset, 63)
        draw.line([top, foot], fill=PALETTE[4], width=2)
        draw.point(foot, fill=OUTLINE)

    # Re-apply a clean 1px outline around the silhouette.
    _outline_silhouette(img)
    return img


def _outline_silhouette(img: Image.Image) -> None:
    """Ensure every opaque pixel touching transparency gets the outline colour."""
    px = img.load()
    w, h = img.size
    opaque = [[px[x, y][3] > 0 for x in range(w)] for y in range(h)]
    for y in range(h):
        for x in range(w):
            if not opaque[y][x]:
                continue
            edge = False
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if nx < 0 or ny < 0 or nx >= w or ny >= h or not opaque[ny][nx]:
                    edge = True
                    break
            if edge:
                px[x, y] = (*OUTLINE, 255)


def moss_tile(rng: random.Random) -> Image.Image:
    """32x32 opaque, seamlessly tileable mossy stone via modular noise."""
    size = 32
    img = Image.new("RGBA", (size, size), (*PALETTE[1], 255))
    px = img.load()
    # Wrap-around value noise: sample a periodic lattice so edges match.
    lattice = [[rng.random() for _ in range(size)] for _ in range(size)]
    for y in range(size):
        for x in range(size):
            # Blend four wrapped neighbours for smooth periodic noise.
            v = (
                lattice[y][x]
                + lattice[y][(x + 1) % size]
                + lattice[(y + 1) % size][x]
                + lattice[(y + 1) % size][(x + 1) % size]
            ) / 4.0
            if v > 0.62:
                px[x, y] = (*PALETTE[2], 255)
            elif v > 0.5:
                px[x, y] = (*PALETTE[1], 255)
            else:
                px[x, y] = (*PALETTE[4], 255)
    # A few light moss specks, placed with modular coordinates.
    for _ in range(10):
        x = rng.randrange(size)
        y = rng.randrange(size)
        px[x, y] = (*PALETTE[5], 255)
    return img


def baked_bg(rng: random.Random) -> Image.Image:
    """Deliberately bad: RGBA but fully opaque (baked background)."""
    img = Image.new("RGBA", (64, 64), (*PALETTE[1], 255))
    draw = ImageDraw.Draw(img)
    draw.ellipse((14, 20, 50, 52), fill=(*PALETTE[2], 255))
    return img


def wrong_size(rng: random.Random) -> Image.Image:
    """Deliberately bad: 60x64 instead of 64x64."""
    frame = beetle_frame(rng, 0)
    return frame.crop((0, 0, 60, 64))


def manifest() -> dict:
    def entry(aid, role, path, status, dims, frames, source, verification):
        return {
            "id": aid,
            "role": role,
            "path": path,
            "status": status,
            "technical": {
                "dimensions": dims,
                "alpha": True,
                "anchor": "bottom-center",
                "frames": frames,
                "filtering": "nearest",
            },
            "visual_locks": ["palette", "silhouette", "proportions", "facing", "light-direction"],
            "source": source,
            "verification": verification,
        }

    good_source = {
        "kind": "generated-or-authored",
        "url_or_tool": "Pillow 12 (procedural, make_assets.py)",
        "creator": "GameSkill example",
        "created_at": CREATED_AT,
        "license": "CC0-1.0",
        "attribution": "Original procedural art, no third-party IP",
        "prompt_or_source_record": "make_assets.py seed=20240607",
    }
    approved_verification = {
        "native_scale_reviewed": True,
        "in_engine_reviewed": False,
        "technical_checks_passed": True,
        "approved_by": "example-runner",
    }
    rejected_verification = {
        "native_scale_reviewed": False,
        "in_engine_reviewed": False,
        "technical_checks_passed": False,
        "approved_by": "",
    }
    empty_source = {
        "kind": "generated-or-authored",
        "url_or_tool": "",
        "creator": "",
        "created_at": "",
        "license": "",
        "attribution": "",
        "prompt_or_source_record": "",
    }

    assets = []
    for i in range(4):
        assets.append(
            entry(
                f"beetle-walk-{i}",
                "player walk cycle frame",
                f"out/beetle-walk-{i}.png",
                "approved",
                "64x64",
                1,
                dict(good_source),
                dict(approved_verification),
            )
        )
    assets.append(
        entry(
            "moss-tile",
            "tileable ground surface",
            "out/moss-tile.png",
            "approved",
            "32x32",
            1,
            dict(good_source),
            dict(approved_verification),
        )
    )
    assets.append(
        entry(
            "beetle-baked-bg",
            "rejected: baked background",
            "out/beetle-baked-bg.png",
            "rejected",
            "64x64",
            1,
            dict(empty_source),
            dict(rejected_verification),
        )
    )
    assets.append(
        entry(
            "beetle-wrong-size",
            "rejected: wrong dimensions",
            "out/beetle-wrong-size.png",
            "rejected",
            "60x64",
            1,
            dict(empty_source),
            dict(rejected_verification),
        )
    )
    return {
        "schema_version": 1,
        "art_direction_brief": "out/art-direction-brief.md",
        "assets": assets,
    }


BRIEF = """# Art direction brief

## Game frame

- Player fantasy: a tiny moss-covered beetle exploring a damp stone garden.
- Core verbs: walk, turn, climb.
- Engine and renderer: 2D sprite renderer, nearest-neighbor.
- Target platforms: desktop and web.
- Camera/view/facing: side view, facing right.
- Native viewport and common display scale: 640x360, integer scale.
- Typical asset size on screen: 64x64 sprites, 32x32 tiles.

## Visual system

- Shape language: rounded ovals, short stubby legs.
- Silhouette priorities: shell dome and head bump read at 64px.
- Value structure: dark outline, mid shell, light highlight.
- Palette roles and exact swatches: outline #1a1e18, shell #689642, highlight #a8c860, legs #78603c, eye #d6e2be.
- Materials and surface cues: chitin shell, moss speckles.
- Edge/line treatment: 1px dark outline.
- Lighting direction and contrast: top-left light, low contrast.
- Detail density and focal hierarchy: shell focal, legs secondary.
- Motion character: gentle waddle.
- Explicit exclusions: no text, no baked background, no third-party IP.

## Technical contract

- Asset dimensions/aspect: 64x64 sprites, 32x32 tiles.
- Alpha/background: transparent sprites, opaque tiles.
- Grid/tile/frame size: 64px sprite grid, 32px tile grid.
- Anchor/pivot/baseline: bottom-center, feet on row 63.
- Filtering/mipmaps/compression: nearest, no mipmaps, lossless PNG.
- Color space: sRGB.
- Texture/poly/material budgets: 6-colour palette, <=48 colours per file.
- Naming and folders: lowercase-hyphenated, out/.

## Visual target

- Approved seed/reference paths: out/beetle-walk-0.png
- Required do/don't examples: do keep feet on row 63; don't bake backgrounds.
- Native-scale gameplay capture: out/preview.png
- Approval owner/date: example-runner / 2024-06-07
"""


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    rng = random.Random(SEED)
    for i in range(4):
        beetle_frame(rng, i).save(OUT / f"beetle-walk-{i}.png")
    moss_tile(rng).save(OUT / "moss-tile.png")
    baked_bg(rng).save(OUT / "beetle-baked-bg.png")
    wrong_size(rng).save(OUT / "beetle-wrong-size.png")
    (OUT / "asset-manifest.json").write_text(json.dumps(manifest(), indent=2) + "\n")
    (OUT / "art-direction-brief.md").write_text(BRIEF)
    print(f"Wrote assets to {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
