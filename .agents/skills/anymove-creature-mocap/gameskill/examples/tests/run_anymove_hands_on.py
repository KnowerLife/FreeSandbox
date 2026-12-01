"""Hands-on on the CPU, no GPU, no fal key, no downloads: fit the dragon's roar with mocap.solve from the joints
the repo ships (examples/dragon_roar/det.npz), check the motion, put it on a stand-in body built from the repo's
rig_info.json with the repo's own blender/apply_motion.py, and check the GLB. Writes out/anymove_hands_on/ and
../screenshot.png."""
import json, os, re, shutil, struct, subprocess, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent              # .../gameskill/examples/tests
SKILL = HERE.parents[2] / "support"                 # the repo's scripts, shipped as upstream-support/ (cwd for mocap.solve)
OUT = HERE.parent / "out" / "anymove_hands_on"
AM_PY = os.environ.get("AM_PY", "/workspace/tools/anymove-venv/bin/python")
BLENDER = os.environ.get("BLENDER", "blender")
passed = failed = 0
def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok); failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)

import ast, math

if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)

# 1. solve
env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", MOCAP_CREATURE="assets/dragon", OMP_NUM_THREADS="4",
           MKL_NUM_THREADS="4", CUDA_VISIBLE_DEVICES="")
t0 = time.time()
r = subprocess.run([AM_PY, "-m", "mocap.solve", "examples/dragon_roar/det.npz",
                    "assets/dragon/rigged/rig_info.json", str(OUT / "motion.json")],
                   cwd=SKILL, env=env, capture_output=True, text=True, timeout=900)
secs = time.time() - t0
(OUT / "solve.log").write_text(r.stdout)
check("mocap.solve fits the dragon's roar on the CPU (no GPU, no downloads)",
      r.returncode == 0 and (OUT / "motion.json").exists(), f"{secs:.0f} s")

def grab(pat):
    mm = re.search(pat, r.stdout)
    return ast.literal_eval(mm.group(1)) if mm else None

reproj = grab(r"reprojection error px:\s*(\{.*?\})") or {}
paw = grab(r"paw height agreement between views:\s*(\{.*?\})") or {}
front, side = reproj.get("front", 1e9), reproj.get("side", 1e9)
check("the two views agree (reprojection under 10 px front, 12 px side; paw agreement score at least 0.85)",
      front < 10 and side < 12 and paw.get("score", 0) >= 0.85,
      f"front {front:.2f} px, side {side:.2f} px, paw {paw.get('score')}")

# 2. motion
m = json.loads((OUT / "motion.json").read_text())
info = json.loads((SKILL / "assets/dragon/rigged/rig_info.json").read_text())
T = len(m["euler"])
check("motion.json covers every bone of the rig on every frame",
      m["bones"] == [b["name"] for b in info["bones"]]
      and all(len(e) == len(m["bones"]) for e in m["euler"])
      and len(m["root_quat"]) == len(m["trans"]) == T and T > 0,
      f"{T} frames x {len(m['bones'])} bones at {m['fps']} fps")

def finite(x):
    if isinstance(x, (list, tuple)):
        return all(finite(v) for v in x)
    return isinstance(x, (int, float)) and math.isfinite(x)

unit = all(abs(math.sqrt(sum(c * c for c in q)) - 1) < 1e-3 for q in m["root_quat"])
check("every rotation is finite and every root quaternion has unit length",
      finite(m["euler"]) and finite(m["root_quat"]) and finite(m["trans"]) and unit)

bad = checked = 0
for t in range(T):
    for i in range(1, len(m["bones"])):
        lim = info["bones"][i].get("limits_deg")
        if not lim:
            continue
        for k in range(3):
            lo, hi = lim[k]
            checked += 1
            if not (lo - 1 <= math.degrees(m["euler"][t][i][k]) <= hi + 1):
                bad += 1
check("the solved Euler angles stay inside the rig's joint limits (1 degree slack)",
      bad == 0, f"{bad} values outside of {checked}")

# 3. stand-in rig
BENV = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", MOCAP_CREATURE=str(SKILL / "assets/dragon"))  # the dragon's framing, not the wolf's default
r = subprocess.run([BLENDER, "-b", "--factory-startup", "-P", str(HERE / "standin_rig.py"),
                    "--", str(SKILL / "assets/dragon/rigged/rig_info.json"),
                    str(OUT / "rigged.blend")], capture_output=True, text=True, timeout=600, env=BENV)
line = next((l for l in r.stdout.splitlines() if l.startswith("STANDIN")), "")
err = float(re.search(r"max_matrix_err=([\d.eE+-]+)", line).group(1)) if line else 1e9
check("a stand-in armature rebuilt from rig_info.json matches its rest matrices",
      r.returncode == 0 and bool(line) and err < 1e-3, line)

# 4. repo blender step
r = subprocess.run([BLENDER, "-b", "--factory-startup", "-P", str(SKILL / "blender/apply_motion.py"),
                    "--", str(OUT / "rigged.blend"), str(SKILL / "assets/dragon/rigged/rig_info.json"),
                    str(OUT / "motion.json"), str(OUT / "apply"), "--paint", "--glb",
                    "--views", "side,front", "--engine", "workbench", "--frames", "0,60,110"],
                   capture_output=True, text=True, timeout=900, env=BENV)
(OUT / "apply.log").write_text(r.stdout + r.stderr)
check("blender/apply_motion.py keys the motion and writes animation.glb",
      r.returncode == 0 and (OUT / "apply/animation.glb").exists()
      and (OUT / "apply/joints.json").exists())

j = json.loads((OUT / "apply/joints.json").read_text())
err = 0.0
if j["names"] == m["joint_names"] and len(j["joints"]) == T:
    for t in range(T):
        for k in range(len(j["names"])):
            a, b = j["joints"][t][k], m["joints"][t][k]
            err = max(err, math.dist(a, b))
zs = [kp["rest"][2] for kp in info["keypoints"]]
scale = max(zs) - min(zs)
check("Blender's joint positions match the solver's (under 2% of the creature's height)",
      j["names"] == m["joint_names"] and len(j["joints"]) == T and err < 0.02 * scale,
      f"max {err*1000:.1f} mm, creature {scale:.2f} m")

# 5. GLB
def read_glb(path):
    data = Path(path).read_bytes()
    magic, ver, _ = struct.unpack("<4sII", data[:12])
    assert magic == b"glTF" and ver == 2
    ln, ty = struct.unpack("<II", data[12:20])
    assert ty == 0x4E4F534A
    return json.loads(data[20:20 + ln])

g = read_glb(OUT / "apply/animation.glb")
check("animation.glb: one skin with every bone, and an animation",
      len(g.get("skins", [])) == 1 and len(g["skins"][0]["joints"]) == len(info["bones"])
      and len(g.get("animations", [])) >= 1,
      f"{len(g['skins'][0]['joints'])} joints, animations {[a.get('name') for a in g['animations']]}")

# Blender's exporter keeps every rotation and the root's translation at full rate and writes constant
# channels (scale, the other bones' translation) as two keys, so read the rotations and the root.
anim = g["animations"][0]
rot, moving, dur = [], 0, 0.0
for ch in anim["channels"]:
    acc = g["accessors"][anim["samplers"][ch["sampler"]]["input"]]
    dur = max(dur, acc["max"][0])
    if ch["target"]["path"] == "rotation":
        rot.append(acc["count"])
    elif ch["target"]["path"] == "translation" and acc["count"] > 2:
        moving += 1
check("the clip keys every bone's rotation on every solved frame and lasts (T-1)/fps",
      len(rot) == len(info["bones"]) and set(rot) == {T} and moving == 1 and abs(dur - (T - 1) / m["fps"]) < 0.05,
      f"{len(rot)} rotation channels x {sorted(set(rot))} keys, {moving} moving translation (the root), {dur:.2f} s")

# 6. renders
pngs = [OUT / "apply" / v / f"f_{f:04d}.png" for v in ("side", "front") for f in (0, 60, 110)]
check("Workbench renders of frames 0, 60 and 110 in both views exist",
      all(p.exists() and p.stat().st_size > 1000 for p in pngs))

# 7. page image
try:
    from PIL import Image, ImageDraw
except ImportError:
    print("INFO no Pillow, page image skipped")
else:
    W, H = 1280, 760
    img = Image.new("RGB", (W, H), (24, 28, 36))
    d = ImageDraw.Draw(img)
    d.text((20, 16), "side view: frames 0 / 60 / 110 (stand-in body on the repo's dragon rig, "
                     "motion solved on the CPU)", fill=(230, 230, 230))
    d.text((20, 380), "front view", fill=(230, 230, 230))
    for row, view in enumerate(("side", "front")):
        x = 20
        for f in (0, 60, 110):
            p = OUT / "apply" / view / f"f_{f:04d}.png"
            if p.exists():
                im = Image.open(p).convert("RGBA")
                im = im.resize((int(im.width * 300 / im.height), 300))
                tile = Image.new("RGBA", (im.width, 300), (60, 64, 72, 255))
                tile.alpha_composite(im)
                tile = tile.convert("RGB")
                img.paste(tile, (x, 40 + row * 360))
                x += im.width + 10
    d.text((20, H - 30), f"reprojection: front {front:.2f} px, side {side:.2f} px; "
                         f"paw score {paw.get('score')}; {T} frames", fill=(200, 200, 200))
    img.save(HERE.parents[1] / "screenshot.png", "PNG")

# Blender's own Python ignores PYTHONDONTWRITEBYTECODE: leave the shipped scripts folder as it was
shutil.rmtree(SKILL / "blender" / "__pycache__", ignore_errors=True)
print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)
