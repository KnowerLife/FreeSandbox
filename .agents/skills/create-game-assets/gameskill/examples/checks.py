#!/usr/bin/env python3
"""Reusable QA helpers for the Moss Beetle example."""

from __future__ import annotations

from pathlib import Path

from PIL import Image


def palette_of(path: Path) -> set[tuple[int, int, int]]:
    """Set of opaque RGB colours in the image."""
    with Image.open(path) as image:
        rgba = image.convert("RGBA")
    colors = rgba.getcolors(maxcolors=1 << 20) or []
    return {rgb[:3] for _count, rgb in colors if rgb[3] > 0}


def _neighbour_diff(a: tuple[int, int, int], b: tuple[int, int, int]) -> int:
    return max(abs(a[i] - b[i]) for i in range(3))


def tile_seam_error(path: Path) -> float:
    """Mean colour jump across the wrap edges divided by the mean jump between
    neighbouring pixels inside the tile. About 1 means the seam is invisible
    when tiled; a tile that was not made to wrap scores far higher."""
    with Image.open(path) as image:
        rgb = image.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    seam = [_neighbour_diff(px[0, y], px[w - 1, y]) for y in range(h)]
    seam += [_neighbour_diff(px[x, 0], px[x, h - 1]) for x in range(w)]
    inner = [_neighbour_diff(px[x, y], px[x + 1, y]) for y in range(h) for x in range(w - 1)]
    inner += [_neighbour_diff(px[x, y], px[x, y + 1]) for y in range(h - 1) for x in range(w)]
    seam_avg = sum(seam) / len(seam)
    inner_avg = sum(inner) / len(inner) or 1.0
    return seam_avg / inner_avg


def bottom_anchor_row(path: Path) -> int:
    """Lowest row (largest y) with any alpha > 0."""
    with Image.open(path) as image:
        alpha = image.convert("RGBA").getchannel("A")
    w, h = alpha.size
    px = alpha.load()
    for y in range(h - 1, -1, -1):
        for x in range(w):
            if px[x, y] > 0:
                return y
    return -1


def manifest_problems(manifest: dict) -> list[str]:
    """List missing source/license/approval fields for approved assets."""
    problems: list[str] = []
    for asset in manifest.get("assets", []):
        if asset.get("status") != "approved":
            continue
        aid = asset.get("id", "<no-id>")
        source = asset.get("source", {})
        for key in ("kind", "url_or_tool", "creator", "created_at", "license", "attribution"):
            if not source.get(key):
                problems.append(f"{aid}: missing source.{key}")
        verification = asset.get("verification", {})
        if not verification.get("approved_by"):
            problems.append(f"{aid}: missing verification.approved_by")
        if not verification.get("technical_checks_passed"):
            problems.append(f"{aid}: technical_checks_passed is false")
    return problems
