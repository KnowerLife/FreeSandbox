"""GameSkill's test of the ForgeSkills pack, on our own Moss Courier / Lantern Lane inputs.

Real tools, real engines, no AI model and no paid API:
  1. install layout: the 27 skills as the ZIP lays them out (.agents/skills/<skill>/ plus
     forgeskills/upstream-support/ for the repo-root tools and docs), strict YAML,
     cross-references, every cited tools/ and docs/ path, relative links; the author's
     validate_skills.py, token_budget.py --strict and pytest suite on that layout
  2. gamedev-reference-reconstruction + blender-headless + visual-iteration in Blender
     (headless): our turnaround sheet -> measure_sheet.py -> character_blockout.py ->
     validate_scene.py -> render_compare_views.py -> compare.py / overlay.py /
     palette_report.py, one change per pass until every gate passes
  3. gamedev-texture-authoring: tex_to_maps.py, tile_seam_check.py, uv_density.py
  4. Godot 4 (gamedev-godot-pipeline, -foliage, -godot-visual-polish): glTF import and
     scale, both foliage shaders rendered and moving in the wind, ablation_capture.gd
     on our street scene with the real OpenGL renderer, ablation_report.py on the result

    BLENDER=... GODOT=... python3 tests/run_tests.py
Needs Python 3.10+ with numpy, Pillow, PyYAML and pytest; Blender 4.2+; Godot 4.x; xvfb-run.
"""
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import yaml
from PIL import Image

HERE = Path(__file__).resolve().parent
EX = HERE.parent
PACK = HERE.parents[2]                      # onsite/forgeskills (or the staged copy)
UP = PACK / "upstream"
SUPPORT = PACK / "support"
OUT = EX / "out"
BLENDER = os.environ.get("BLENDER", "blender")
GODOT = os.environ.get("GODOT", "godot")
SPEC = json.loads((EX / "moss_courier.json").read_text())
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok)
    failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)


def run(cmd, cwd=None, timeout=300):
    r = subprocess.run([str(c) for c in cmd], cwd=cwd, capture_output=True, text=True,
                       timeout=timeout)
    return r.returncode, r.stdout + r.stderr


def tagged_json(text):
    m = re.search(r"@@JSON@@(.*)", text)
    return json.loads(m.group(1)) if m else None


if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir()

# ---------------------------------------------------------------- 1. install layout
SKILLS = OUT / "project" / ".agents" / "skills"
SKILLS.mkdir(parents=True)
subs = sorted(d.name for d in UP.iterdir() if (d / "SKILL.md").is_file())
for s in subs:
    shutil.copytree(UP / s, SKILLS / s)
shutil.copytree(SUPPORT, SKILLS / "forgeskills" / "upstream-support")
REPO = SKILLS / "forgeskills" / "upstream-support"
check("27 skills install one level down; gamedev-unity-pipeline (not run here) is left out",
      len(subs) == 27 and "gamedev-unity-pipeline" not in subs and
      all((SKILLS / s / "SKILL.md").is_file() for s in subs), f"{len(subs)} skills")

fm_bad, when_bad, long_bad = [], [], []
texts = {}
for s in subs:
    t = (SKILLS / s / "SKILL.md").read_text(encoding="utf-8")
    texts[s] = t
    try:
        fm = yaml.safe_load(t.split("---")[1])
        if fm.get("name") != s:
            fm_bad.append(s)
        d = " ".join(str(fm.get("description", "")).split())
        if len(d) > 1024:
            long_bad.append(s)
        if not re.search(r"\bUse (this )?(when|whenever|at|for|after|before|to)\b", d):
            when_bad.append(s)
    except Exception as e:  # noqa: BLE001
        fm_bad.append(f"{s} ({e})")
check("every frontmatter parses as strict YAML and name equals the folder", not fm_bad, ", ".join(fm_bad))
check("every description is at most 1024 characters", not long_bad, ", ".join(long_bad))
check("every description says when to use it", not when_bad, ", ".join(when_bad))

refs = set()
for s, t in texts.items():
    refs |= set(re.findall(r"`(gamedev-[a-z0-9-]+)`", t))
missing = sorted(r for r in refs if not (SKILLS / r / "SKILL.md").is_file())
check("every `gamedev-*` cross-reference resolves to an installed skill", not missing,
      f"{len(refs)} referenced; missing {missing}" if missing else f"{len(refs)} referenced")

cited = set()
for p in SKILLS.glob("gamedev-*/**/*.md"):
    cited |= set(re.findall(r"\b((?:tools|docs)/[A-Za-z0-9_./-]+\.(?:py|gd|md))", p.read_text(encoding="utf-8")))
cited.discard("docs/brief.md")              # an output the orchestrator asks you to write
absent = sorted(c for c in cited if not (REPO / c).is_file())
check("every tools/ and docs/ file the skills cite ships in forgeskills/upstream-support/",
      not absent and len(cited) >= 10, f"{len(cited)} paths" + (f"; missing {absent}" if absent else ""))

need_note = [s for s, t in texts.items() if re.search(r"\b(tools|docs)/", t.split("---", 2)[2])
             and s != "gamedev-orchestrator"]
no_note = [s for s in need_note if "../forgeskills/upstream-support/" not in texts[s]]
check("each skill that runs tools/ says where the installed copy is", need_note and not no_note,
      f"{len(need_note)} skills" + (f"; missing {no_note}" if no_note else ""))

broken = []
for p in SKILLS.glob("gamedev-*/**/*.md"):
    prose = re.sub(r"```.*?```", "", p.read_text(encoding="utf-8"), flags=re.S)
    for link in re.findall(r"\]\(([^)#\s]+)\)", prose):
        if "://" in link or link.startswith("mailto:"):
            continue
        if not (p.parent / link).exists():
            broken.append(f"{p.relative_to(SKILLS)} -> {link}")
check("every relative link in the installed skills resolves", not broken, "; ".join(broken[:5]))

proj = OUT / "project"
(proj / "tools").symlink_to(REPO / "tools")
(proj / "docs").symlink_to(REPO / "docs")
code, out = run([sys.executable, REPO / "tools" / "validate_skills.py", "--root", proj, "--json"])
rep = json.loads(out[out.index("{"):]) if "{" in out else {}
check("author's validate_skills.py on the installed .agents/skills layout: 27 skills, 0 errors",
      code == 0 and rep.get("skills_found") == 27 and rep.get("errors", rep.get("error_count", 1)) in (0, []),
      f"exit {code}, found {rep.get('skills_found')}")
broken_proj = OUT / "broken"
shutil.copytree(proj, broken_proj, symlinks=True)
shutil.rmtree(broken_proj / ".agents" / "skills" / "gamedev-verification")
code_b, out_b = run([sys.executable, REPO / "tools" / "validate_skills.py", "--root", broken_proj])
check("the validator fails when a referenced skill is missing (the gate is real)",
      code_b != 0 and "gamedev-verification" in out_b, f"exit {code_b}")
view = OUT / "view"                         # token_budget.py reads <root>/skills/
view.mkdir()
(view / "skills").symlink_to(SKILLS)
code, out = run([sys.executable, REPO / "tools" / "token_budget.py", "--root", view, "--strict"])
check("author's token_budget.py --strict: every description and body within its cap (skill text with our edits, before the update-check footer)", code == 0,
      out.strip().splitlines()[-1][:120] if out.strip() else f"exit {code}")
code, out = run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests"], cwd=REPO)
m = re.search(r"(\d+) passed", out)
check("author's pytest suite for the measurement tools passes", code == 0 and m and int(m.group(1)) >= 9,
      (m.group(0) if m else out[-200:]))

# ------------------------------------------------- 2. reference reconstruction (Blender)
TOOLS = REPO / "tools"
B = OUT / "blender"


def blender(mode):
    code, text = run([BLENDER, "-b", "--factory-startup", "-P", HERE / "blender_build.py", "--",
                      "--tools", TOOLS, "--mode", mode, "--spec", EX / "moss_courier.json",
                      "--out", B / mode])
    return code, tagged_json(text), text


code, tgt, _ = blender("target")
check("target model: validate_scene gate passes (height within 2% of 1.20 m, nothing stray)",
      code == 0 and tgt and tgt["validate"]["pass"],
      f"height {tgt['validate']['bounds']['height'] if tgt else '?'} m")
glb = B / "target" / "moss_courier.glb"
check("target exported as glTF for the engine", glb.is_file() and glb.stat().st_size > 10000,
      f"{glb.stat().st_size if glb.is_file() else 0} bytes")

code, out = run([sys.executable, HERE / "make_inputs.py", B / "target", OUT / "in"])
IN = OUT / "in"
check("our turnaround sheet and textures are made", code == 0 and (IN / "sheet.png").is_file())

code, out = run([sys.executable, TOOLS / "refmatch" / "measure_sheet.py", "--sheet", IN / "sheet.png",
                 "--crop", "40,120,600,700", "--square", "--palette", "--out", IN / "ref_front.png"])
box = re.search(r"tight subject box: \((\d+), (\d+), (\d+), (\d+)\)", out)
sheet_pal = json.loads(out[out.index("["):]) if "[" in out else []
ref = Image.open(IN / "ref_front.png")
check("measure_sheet.py isolates the front figure inside its panel as a square target",
      code == 0 and box and ref.width == ref.height and 40 < int(box.group(1)) and int(box.group(3)) < 600,
      f"box {box.groups() if box else None}, {ref.size}")
coat = np.array([int(SPEC['palette']['coat'][i:i + 2], 16) for i in (1, 3, 5)]) / 255
top = np.array(sheet_pal[0]["rgb"]) if sheet_pal else np.zeros(3)
check("measure_sheet.py --palette: the largest subject colour is the green coat, no backdrop grey",
      len(sheet_pal) == 8 and top[1] > top[0] and top[1] > top[2]
      and all(abs(c["rgb"][0] - 0.77) > 0.05 for c in sheet_pal), f"top {sheet_pal[0]['hex'] if sheet_pal else None}")
(OUT / "sheet_palette.json").write_text(json.dumps(sheet_pal))

code, st, _ = blender("stray")
bad = {c["name"]: c for c in st["validate"]["checks"]} if st else {}
check("validate_scene.py fails a scene with a parcel left floating 1.4 m away, and names it",
      st and not st["validate"]["pass"] and not bad["no_stray_geometry"]["pass"]
      and "Parcel_lost" in json.dumps(bad["no_stray_geometry"]["detail"]))

passes = {}
for mode in ("blockout", "fixed", "capped", "final"):
    code, res, _ = blender(mode)
    shot = B / mode / "view_front.png"
    ok = code == 0 and res and res["validate"]["pass"] and shot.is_file()
    alpha = np.asarray(Image.open(shot).convert("RGBA"))[..., 3] if shot.is_file() else np.zeros((1, 1))
    check(f"pass '{mode}': built, gated by validate_scene and rendered with transparent film",
          ok and alpha.min() == 0 and alpha.max() == 255)
    rep_path = OUT / f"compare_{mode}.json"
    code, out = run([sys.executable, TOOLS / "refmatch" / "compare.py", "--ref", IN / "ref_front.png",
                     "--test", shot, "--out", rep_path])
    passes[mode] = json.loads(rep_path.read_text()) if rep_path.is_file() else None
check("compare.py --out writes a JSON report (with GameSkill's int fix)",
      all(passes.values()), "")
P = {k: (v or {"checks": {}, "silhouette_iou": 0}) for k, v in passes.items()}
c = lambda k, n: P[k]["checks"].get(n, {}).get("pass")  # noqa: E731
check("pass 0, the default human blockout, fails the 0.85 silhouette gate",
      P["blockout"]["silhouette_iou"] < 0.85 and not P["blockout"].get("overall_pass"),
      f"IoU {P['blockout']['silhouette_iou']}")
check("pass 1, one change (measured fractions), clears the silhouette gate and raises IoU",
      c("fixed", "silhouette_iou") and P["fixed"]["silhouette_iou"] > P["blockout"]["silhouette_iou"] + 0.2,
      f"IoU {P['blockout']['silhouette_iou']} -> {P['fixed']['silhouette_iou']}")
berr = P["fixed"].get("band_errors_pct", [0])
check("the band profile names what is still wrong: the top band (the missing cap) is the worst",
      not c("fixed", "band_max_err_pct") and int(np.argmax(berr)) == 0, f"band errors {berr}")
check("pass 2, one change (+cap), passes every shape gate: bands <= 5%, aspect <= 3%",
      c("capped", "silhouette_iou") and c("capped", "band_max_err_pct") and c("capped", "aspect_dev_pct"),
      f"max band {P['capped'].get('band_max_err_pct')}")
check("pass 2 is still grey, so the palette gate fails",
      not c("capped", "mean_delta_e"), f"dE {P['capped']['checks'].get('mean_delta_e', {}).get('value')}")
check("pass 3, one change (+palette), passes every gate",
      P["final"].get("overall_pass") is True, f"IoU {P['final']['silhouette_iou']}")
check("compare.py masks the render from alpha and keys the sheet crop",
      P["final"].get("mask_source") == "alpha/keyed", P["final"].get("mask_source"))

code, out = run([sys.executable, TOOLS / "refmatch" / "overlay.py", "--ref", IN / "ref_front.png",
                 "--test", B / "blockout" / "view_front.png", "--out", OUT / "diag_blockout.png"])
diag = Image.open(OUT / "diag_blockout.png").convert("RGB") if (OUT / "diag_blockout.png").is_file() else None
arr = np.asarray(diag) if diag else np.zeros((1, 1, 3))
red = ((arr[..., 0] > 180) & (arr[..., 1] < 90) & (arr[..., 2] < 90)).sum()
cyan = ((arr[..., 0] < 90) & (arr[..., 1] > 160) & (arr[..., 2] > 160)).sum()
check("overlay.py draws reference, render and the disagreement (red = reference only, cyan = render only)",
      code == 0 and diag and diag.width > 2 * diag.height and red > 500 and cyan > 500,
      f"{diag.size if diag else None}, red {red}, cyan {cyan}")

rows = {}
for mode in ("capped", "final"):
    code, out = run([sys.executable, TOOLS / "refmatch" / "palette_report.py", "--palette",
                     OUT / "sheet_palette.json", "--render", B / mode / "view_front.png",
                     "--out", OUT / f"palette_{mode}.json"])
    rows[mode] = json.loads((OUT / f"palette_{mode}.json").read_text()) if code == 0 else []
mean = {k: float(np.mean([r["delta_e"] for r in v])) if v else 99 for k, v in rows.items()}
check("palette_report.py: per-colour dE is OFF on the grey pass and under 12 on the painted pass",
      mean["capped"] > 12 and mean["final"] <= 12, f"mean dE {mean['capped']:.1f} -> {mean['final']:.1f}")

# ---------------------------------------------------------------- 3. textures
TEX = OUT / "tex"
TEX.mkdir()
code, out = run([sys.executable, TOOLS / "texture" / "tex_to_maps.py", "--albedo", IN / "cobble.png",
                 "--out", TEX / "cobble", "--strength", "0.6", "--ao"])
maps = {k: TEX / f"cobble_{k}.png" for k in ("roughness", "normal")}
cav = sorted(TEX.glob("cobble_*.png"))
check("tex_to_maps.py writes roughness, normal and cavity maps at the albedo's size",
      code == 0 and all(p.is_file() and Image.open(p).size == (256, 256) for p in maps.values()) and len(cav) >= 3,
      ", ".join(p.name for p in cav))
if maps["normal"].is_file():
    n = np.asarray(Image.open(maps["normal"]).convert("RGB"), dtype=np.float32) / 127.5 - 1
    ln = np.linalg.norm(n, axis=2)
    check("the normal map decodes to unit tangent-space normals facing out (z > 0)",
          abs(float(ln.mean()) - 1) < 0.05 and float(n[..., 2].min()) > 0, f"|n| {ln.mean():.3f}")
else:
    check("the normal map decodes to unit tangent-space normals facing out (z > 0)", False)
code_ok, _ = run([sys.executable, TOOLS / "texture" / "tile_seam_check.py", "--image", IN / "cobble.png",
                  "--out", TEX / "tile_preview.png"])
check("tile_seam_check.py passes our whole-period cobblestone (exit 0)", code_ok == 0)
code_bad, out = run([sys.executable, TOOLS / "texture" / "tile_seam_check.py", "--image", IN / "cobble_bad.png"])
check("tile_seam_check.py fails the same stones with a light falloff (exit 1, vertical seam)",
      code_bad == 1 and "[FAIL] vertical_step_ratio" in out)
code, kit, _ = blender("kit")
obj = B / "kit" / "crates.obj"
code_u, out_u = run([sys.executable, TOOLS / "texture" / "uv_density.py", "--obj", obj, "--texel", "1024", "--json"])
ud = json.loads(out_u[out_u.index("{"):]) if "{" in out_u else {}
check("uv_density.py fails a kit where one crate was scaled 3x without rescaling its UVs (exit 1)",
      code_u == 1 and ud.get("spread_ratio") == 3.0 and "Crate_scaled" in " ".join(ud.get("problems", [])),
      f"exit {code_u}, spread {ud.get('spread_ratio')}x")
ratio = ud.get("spread_ratio")
code_u2, _ = run([sys.executable, TOOLS / "texture" / "uv_density.py", "--obj", obj, "--texel", "1024",
                  "--max-ratio", "3.2"])
check("the same kit passes once the allowed spread is above the measured 3x (the threshold is the gate)",
      code_u2 == 0 and ratio == 3.0, f"spread {ratio}x, allowed 3.2x")

# ---------------------------------------------------------------- 4. Godot
GD = OUT / "godot"
shutil.copytree(EX / "godot", GD)
shutil.copytree(TOOLS / "godot", GD / "forge_tools")
shutil.copytree(SKILLS / "gamedev-foliage" / "assets", GD / "foliage")
shutil.copy(glb, GD / "moss_courier.glb")
ERR = re.compile(r"SCRIPT ERROR|Parse Error|SHADER ERROR|Failed to load|Failed loading|Invalid call")
code, out = run([GODOT, "--headless", "--path", GD, "--import"])
check("Godot imports the project and our glTF with no script or shader errors",
      code == 0 and not ERR.search(out) and (GD / ".godot" / "imported").is_dir())
code, out = run([GODOT, "--headless", "--path", GD, "-s", "measure_glb.gd"])
gm = tagged_json(out)
bh = tgt["validate"]["bounds"]["height"] if tgt else 0
check("godot-pipeline scale check: the glTF stands on y=0 at the height Blender measured (within 1%)",
      gm and abs(gm["size"][1] - bh) / bh < 0.01 and abs(gm["pos"][1]) < 0.02,
      f"Godot {gm['size'][1]:.4f} m vs Blender {bh} m" if gm else out[-200:])
code, out = run([GODOT, "--headless", "--path", GD, "-s", "build_scenes.gd"])
check("our Lantern Lane and foliage scenes build and save", code == 0 and "SAVE lane 0" in out and "SAVE foliage 0" in out
      and not ERR.search(out))
XV = ["xvfb-run", "-a", "-s", "-screen 0 1280x720x24"]
code, out = run(XV + [GODOT, "--path", GD, "--rendering-driver", "opengl3", "--resolution", "640x360",
                      "-s", "shoot_foliage.gd", "--", OUT / "foliage"])
fa, fb = OUT / "foliage_a.png", OUT / "foliage_b.png"
ok = code == 0 and fa.is_file() and fb.is_file() and not ERR.search(out)
check("both gamedev-foliage shaders compile and render (no shader errors)", ok, f"exit {code}")
if ok:
    a = np.asarray(Image.open(fa).convert("RGB")).astype(int)
    b = np.asarray(Image.open(fb).convert("RGB")).astype(int)
    green = ((a[..., 1] > a[..., 0] + 25) & (a[..., 1] > a[..., 2])).mean() * 100
    moved = (np.abs(a - b).sum(2) > 12)
    check("leaf cards and grass are on screen", green > 2, f"{green:.1f}% green pixels")
    check("the wind moves both the bush and the grass between two frames 1 s apart",
          moved[:, :300].mean() > 0.002 and moved[:, 300:].mean() > 0.002,
          f"{moved[:, :300].mean() * 100:.2f}% / {moved[:, 300:].mean() * 100:.2f}% pixels changed")
else:
    check("leaf cards and grass are on screen", False)
    check("the wind moves both the bush and the grass between two frames 1 s apart", False)
ABL = OUT / "ablation"
code, out = run(XV + [GODOT, "--path", GD, "--rendering-driver", "opengl3", "--resolution", "640x360",
                      "lane.tscn", "--", f"--ablation-out={ABL}"])
aj = json.loads((ABL / "ablation.json").read_text()) if (ABL / "ablation.json").is_file() else {}
want = {"sun_shadows", "glow", "fog", "msaa_3d", "node_LampGlass"}
check("ablation_capture.gd runs on our scene with the real renderer: 2 viewpoints, 5 settings, paired runs",
      code == 0 and len(aj.get("views", [])) == 2 and want <= set(aj.get("toggles", []))
      and not ERR.search(out), f"{aj.get('renderer')}, toggles {aj.get('toggles')}")
shots = list(ABL.glob("v*_*.png"))
check("one screenshot per measured run is written next to ablation.json",
      len(shots) == 2 * (2 * len(aj.get("toggles", [])) + 2), f"{len(shots)} screenshots")
code, out = run([sys.executable, TOOLS / "godot" / "ablation_report.py", "--dir", ABL, "--json"])
ar = json.loads(out[out.index("{"):]) if code == 0 and "{" in out else {}
st = {s["setting"]: s for s in ar.get("settings", [])}
check("ablation_report.py gives every setting a verdict against the noise floor",
      code == 0 and want <= set(st) and all(s.get("verdict") for s in st.values()),
      ", ".join(f"{k} {v.get('verdict')}" for k, v in st.items()))
sh = st.get("sun_shadows", {})
check("shadows are measured as costing frame time and visibly changing the image",
      sh.get("cost_ms", 0) > max(v["noise_ms"] for v in ar.get("views", [{"noise_ms": 0}]))
      and sh.get("verdict") in ("earns", "cheap"), f"{sh.get('cost_ms')} ms, {sh.get('verdict')}")
code_b, out_b = run([sys.executable, TOOLS / "godot" / "ablation_report.py", "--dir", ABL, "--budget-ms", "1"])
check("ablation_report.py exits 1 when the scene is over a 1 ms budget", code_b == 1, f"exit {code_b}")

print(f"RESULT {passed}/{passed + failed}")
sys.exit(0 if failed == 0 else 1)
