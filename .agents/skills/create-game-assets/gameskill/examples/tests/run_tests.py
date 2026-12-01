#!/usr/bin/env python3
"""Plain-python test runner for the Moss Beetle example. Prints PASS/FAIL lines."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from PIL import Image

EXAMPLES = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(EXAMPLES))

import checks  # noqa: E402

OUT = EXAMPLES / "out"


def locate() -> Path:
    installed = EXAMPLES.parent.parent / "scripts" / "asset_report.py"
    if installed.is_file():
        return EXAMPLES.parent.parent
    return EXAMPLES.parent.parent / "upstream"


SKILL = locate()
ASSET_REPORT = SKILL / "scripts" / "asset_report.py"
PREVIEW = SKILL / "scripts" / "build_preview_sheet.py"

RESULTS: list[tuple[str, bool, str]] = []


def record(name: str, ok: bool, detail: str = "") -> None:
    RESULTS.append((name, ok, detail))


def run(args: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, *args], capture_output=True, text=True
    )


def main() -> int:
    # 1. make_assets runs.
    proc = run([str(EXAMPLES / "make_assets.py")])
    record("make_assets_runs", proc.returncode == 0, proc.stderr.strip())

    frames = [OUT / f"beetle-walk-{i}.png" for i in range(4)]

    # 2. asset_report on 4 walk frames.
    proc = run(
        [str(ASSET_REPORT), *map(str, frames), "--expect-size", "64x64",
         "--require-alpha", "--max-colors", "48", "--json"]
    )
    ok = proc.returncode == 0
    has_alpha = False
    if ok:
        try:
            data = json.loads(proc.stdout)
            has_alpha = all(a.get("has_alpha") for a in data["assets"])
        except (json.JSONDecodeError, KeyError):
            ok = False
    record("asset_report_walk_frames", ok and has_alpha, proc.stderr.strip())

    # 3. baked background rejected.
    proc = run([str(ASSET_REPORT), str(OUT / "beetle-baked-bg.png"), "--require-alpha"])
    record("baked_bg_rejected", proc.returncode == 1, f"rc={proc.returncode}")

    # 4. wrong size rejected.
    proc = run([str(ASSET_REPORT), str(OUT / "beetle-wrong-size.png"), "--expect-size", "64x64"])
    record("wrong_size_rejected", proc.returncode == 1, f"rc={proc.returncode}")

    # 5. moss tile colour budget.
    proc = run([str(ASSET_REPORT), str(OUT / "moss-tile.png"), "--max-colors", "3"])  # the tile uses 4 colours
    record("moss_tile_budget_fail", proc.returncode == 1, f"rc={proc.returncode}")

    # 6. moss tile generous budget passes.
    proc = run([str(ASSET_REPORT), str(OUT / "moss-tile.png"), "--max-colors", "48"])
    record("moss_tile_budget_pass", proc.returncode == 0, f"rc={proc.returncode}")

    # 7. preview sheet size matches formula.
    preview_out = OUT / "preview.png"
    columns, cell, padding = 4, 192, 12
    proc = run(
        [str(PREVIEW), *map(str, frames), "--out", str(preview_out),
         "--columns", str(columns), "--cell-size", str(cell), "--padding", str(padding)]
    )
    ok = proc.returncode == 0 and preview_out.is_file()
    if ok:
        with Image.open(preview_out) as sheet:
            cell_w = cell + padding * 2
            cell_h = cell + 24 + padding * 2
            rows = 1
            ok = sheet.size == (cell_w * columns, cell_h * rows)
    record("preview_sheet_size", ok, proc.stderr.strip())

    # 8. shared palette.
    palettes = [checks.palette_of(f) for f in frames]
    shared = set.intersection(*palettes) if palettes else set()
    union = set.union(*palettes) if palettes else set()
    record("shared_palette", shared == union and len(union) <= 6, f"union={len(union)}")

    # 9. feet on row 63.
    anchors = [checks.bottom_anchor_row(f) for f in frames]
    record("feet_on_row_63", all(a == 63 for a in anchors), f"anchors={anchors}")

    # 10. tile seam.
    seam = checks.tile_seam_error(OUT / "moss-tile.png")
    record("tile_seam", seam <= 1.5, f"seam ratio={seam:.2f} (wrap-edge jump / interior jump)")
    # Control: a left-to-right gradient does not wrap and must fail the same gate.
    grad = Image.new("RGB", (32, 32))
    grad.putdata([(x * 8, 80, 60) for y in range(32) for x in range(32)])
    grad.save(OUT / "control-gradient.png")
    ctrl = checks.tile_seam_error(OUT / "control-gradient.png")
    record("tile_seam_control_fails", ctrl > 1.5, f"gradient seam ratio={ctrl:.2f}")

    # 11. 3x3 repeat written.
    with Image.open(OUT / "moss-tile.png") as tile:
        tile = tile.convert("RGBA")
        w, h = tile.size
        repeat = Image.new("RGBA", (w * 3, h * 3))
        for ty in range(3):
            for tx in range(3):
                repeat.paste(tile, (tx * w, ty * h))
        repeat.save(OUT / "moss-3x3.png")
    record("moss_3x3_written", (OUT / "moss-3x3.png").is_file())

    # 12. manifest parses and follows schema keys.
    manifest_path = OUT / "asset-manifest.json"
    manifest = {}
    ok = False
    try:
        manifest = json.loads(manifest_path.read_text())
        ok = (
            manifest.get("schema_version") == 1
            and "art_direction_brief" in manifest
            and isinstance(manifest.get("assets"), list)
            and all(
                {"id", "role", "path", "status", "technical", "visual_locks", "source", "verification"}
                <= set(a)
                for a in manifest["assets"]
            )
        )
    except (OSError, json.JSONDecodeError):
        ok = False
    record("manifest_schema", ok)

    # 13. manifest_problems flags nothing for approved entries.
    problems = checks.manifest_problems(manifest)
    record("manifest_approved_clean", not problems, "; ".join(problems))

    # 14. rejected entries are not approved.
    rejected = [a for a in manifest.get("assets", []) if a.get("status") == "rejected"]
    record("rejected_marked", len(rejected) == 2, f"count={len(rejected)}")

    # 15. naming: no spaces/uppercase.
    bad_names = [
        p.name for p in OUT.glob("*.png")
        if " " in p.name or p.name != p.name.lower()
    ]
    record("naming", not bad_names, ", ".join(bad_names))

    # 16. brief written.
    record("brief_written", (OUT / "art-direction-brief.md").is_file())

    failed = 0
    for name, ok, detail in RESULTS:
        if ok:
            print(f"PASS {name}")
        else:
            failed += 1
            print(f"FAIL {name}: {detail}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
