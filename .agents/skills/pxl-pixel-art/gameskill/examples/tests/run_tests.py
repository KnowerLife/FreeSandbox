"""pxl (claude-pxl) checks, no AI model needed:
1. the author's own checks (npm ci, typecheck, node --test) on a copy of the skill, as the repo's CI runs them;
2. the Template from SKILL.md, built with `PXL build`: sprites, the palette-swap variant, the scene and the sheet JSON;
3. what SKILL.md promises: mirroring, auto-outline, palette swap, animation strips + GIF, `pxl ascii`,
   file:line:col errors with "did you mean" hints, and one broken asset not stopping the others;
4. the CI smoke build of examples/shop.px.js.
Needs Node 22.18+ (pxl runs its TypeScript sources directly) and Python 3 with Pillow."""
import json, re, shutil, subprocess, sys
from pathlib import Path
from PIL import Image
HERE = Path(__file__).resolve().parent
SKILL = HERE.parents[2] / "upstream"
OUT = HERE.parent / "out"
passed = failed = 0
def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok); failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)
def run(cmd, cwd, timeout=300):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout)
    return r.returncode, r.stdout + r.stderr
if OUT.exists(): shutil.rmtree(OUT)
COPY = OUT / "pxl-pixel-art"
shutil.copytree(SKILL, COPY)
code, node = run(["node", "--version"], COPY)
print(f"INFO node {node.strip()}, python {sys.version.split()[0]}")
PXL = ["node", str(COPY / "bin" / "pxl.js")]
summary = {"node": node.strip()}

# 1. author checks
code, out = run(["npm", "ci", "--no-audit", "--no-fund"], COPY)
check("npm ci installs the dev dependencies", code == 0, out.strip().splitlines()[-1][:120] if out.strip() else "")
code, out = run(["npm", "run", "typecheck"], COPY)
check("author typecheck (tsc -p tsconfig.json) passes", code == 0, "0 errors" if code == 0 else out.strip()[-200:])
code, out = run(["npm", "test"], COPY)
p = re.search(r"# pass (\d+)", out); f = re.search(r"# fail (\d+)", out)
summary["tests"] = f"{p.group(1) if p else '?'} pass, {f.group(1) if f else '?'} fail"
check("author test suite (node --test test/**/*.test.ts) passes", code == 0 and p and int(p.group(1)) > 0, summary["tests"])

# 2. SKILL.md Template
W = OUT / "work"; W.mkdir()
md = (COPY / "SKILL.md").read_text()
i = md.index("## Template"); a = md.index("```js", i) + 5; b = md.index("```", a)
(W / "art.px.js").write_text(md[a:b])
code, out = run(PXL + ["build", "art.px.js"], W)
o = W / "out"
want = ["sprites/slime.png", "sprites/slime_red.png", "sprites/chest.png", "scenes/meadow.png", "chars.png", "chars.json"]
missing = [w for w in want if not (o / w).exists()]
check("SKILL.md Template builds (exit 0) and writes 3 sprites, the scene and the sheet", code == 0 and not missing,
      "missing: " + ", ".join(missing) if missing else "; ".join(l for l in out.splitlines() if l.startswith(("sprite", "scene", "sheet"))))
previews = sorted(p.name for p in (o / "_preview").glob("*.png"))
check("upscaled previews written to out/_preview/ for the agent to look at", len(previews) == 5, ", ".join(previews))
if not missing:
    slime = Image.open(o / "sprites/slime.png").convert("RGBA"); red = Image.open(o / "sprites/slime_red.png").convert("RGBA")
    w, h = slime.size; px = slime.load()
    sym = all(px[x, y] == px[w - 1 - x, y] for y in range(h) for x in range(w))
    check("mx: true mirrors the half-written slime (left = right, pixel for pixel)", sym, f"{w}x{h} from a 7-wide half grid")
    K = (0x1b, 0x16, 0x30, 255)
    def edge(x, y):
        return any(not (0 <= x + dx < w and 0 <= y + dy < h) or px[x + dx, y + dy][3] == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    rim = [px[x, y] for y in range(h) for x in range(w) if px[x, y][3] and edge(x, y)]
    check("outline: \"k\" puts the outline colour on every edge pixel", rim and all(c == K for c in rim), f"{sum(c == K for c in rim)}/{len(rim)} edge pixels are #1b1630")
    cols = {c[:3] for c in red.get_flattened_data() if c[3]}; green = {(0x8c, 0xcf, 0x63), (0x4c, 0x8a, 0x44)}; reds = {(0xe2, 0x58, 0x5e), (0xa6, 0x3a, 0x4c)}
    same_mask = [c[3] for c in slime.get_flattened_data()] == [c[3] for c in red.get_flattened_data()]
    check("slime_red (base + swap, one line) has the same shape with greens swapped for reds", same_mask and not (cols & green) and reds <= cols,
          f"colours: {sorted('#%02x%02x%02x' % c for c in cols)}")
    sheet = json.loads((o / "chars.json").read_text())
    frames = sorted(sheet.get("frames", {}))
    check("sheet chars.json is TexturePacker-style and lists slime*, chest", frames == ["chest", "slime", "slime_red"] and "meta" in sheet,
          f"frames {frames}, meta.size {sheet.get('meta', {}).get('size')}")
    code, out = run(PXL + ["ascii", "art.px.js", "slime"], W)
    rows = [m.group(1) for m in (re.match(r"^\s*\d+ ([.\w]+)$", l) for l in out.splitlines()) if m]
    ok = code == 0 and len(rows) == h and all((rows[y][x] == ".") == (px[x, y][3] == 0) for y in range(h) for x in range(w))
    check("pxl ascii prints the same sprite as the PNG (keys + rulers)", ok, f"{len(rows)} rows")

# 3. animation, errors
shutil.copy(HERE / "anim.px.js", W); shutil.copy(HERE / "broken.px.js", W); shutil.copy(HERE / "typo.px.js", W)
code, out = run(PXL + ["build", "anim.px.js", "--out", "anim_out"], W)
a = W / "anim_out" / "anims"
gif = a / "blob.gif"; meta = json.loads((a / "blob.json").read_text()) if (a / "blob.json").exists() else {}
n = 0
if gif.exists():
    g = Image.open(gif); n = getattr(g, "n_frames", 1)
check("anim() writes a strip, frame JSON and an animated GIF with every frame", code == 0 and gif.exists() and n == 3 and len(meta.get("frames", {})) == 3,
      f"GIF frames {n}, JSON frames {len(meta.get('frames', {}))}")
code, out = run(PXL + ["build", "broken.px.js", "--out", "broken_out"], W)
check("an unknown colour key is reported at file:line:col and the build exits non-zero", code != 0 and re.search(r"broken\.px\.js:\d+:\d+: sprite 'broken'", out),
      next((l for l in out.splitlines() if l.startswith("error")), "")[:140])
check("one broken asset does not stop the others (good.png still written)", (W / "broken_out/sprites/good.png").exists())
code, out = run(PXL + ["build", "typo.px.js", "--out", "typo_out"], W)
check("a misspelt option gets a \"did you mean\" hint", code != 0 and "did you mean 'outline'" in out, next((l for l in out.splitlines() if l.startswith("error")), "")[:140])

# 4. CI smoke build
code, out = run(PXL + ["build", str(COPY / "examples/shop.px.js"), "--no-preview", "--out", str(W / "shop_out")], W)
built = len(list((W / "shop_out").rglob("*.png")))
check("examples/shop.px.js builds with --no-preview, as the repo CI does", code == 0 and built > 0, f"{built} PNGs")
(OUT / "summary.json").write_text(json.dumps(summary))
print(f"{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
