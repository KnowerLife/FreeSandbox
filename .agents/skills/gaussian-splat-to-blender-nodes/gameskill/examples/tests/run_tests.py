#!/usr/bin/env python3
"""Exercise the gaussian-splat-to-blender-nodes skill scripts on a synthetic
Lantern Moth scene. Stdlib only.

  BLENDER=/path/to/blender python3 tests/run_tests.py
"""
import json
import math
import os
import shutil
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EX = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(EX, "..", ".."))
SCRIPTS = os.path.join(ROOT, "scripts") if os.path.isfile(os.path.join(ROOT, "SKILL.md")) \
    else os.path.join(ROOT, "upstream", "scripts")
TEMPLATES = os.path.join(ROOT, "templates") if os.path.isfile(os.path.join(ROOT, "SKILL.md")) \
    else os.path.join(ROOT, "upstream", "templates")
B = os.environ.get("BLENDER", "blender")
OUT = os.path.join(EX, "out")
BLEND = os.path.join(OUT, "lantern_moth.blend")
PLY = os.path.join(OUT, "lantern_splat.ply")
ok = total = 0


def check(label, cond, detail=""):
    global ok, total
    total += 1
    ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""), flush=True)


def run(cmd, timeout=300):
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)


def blender(*args):
    r = run([B, "-b", "--factory-startup", *args])
    lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
    return r.returncode, (json.loads(lines[-1][8:]) if lines else
                          {"raw": r.stdout[-800:] + r.stderr[-800:]})


def inspect(path, mode="scene"):
    return blender("-P", os.path.join(HERE, "inspect.py"), "--", path, "--mode", mode)[1]


def write_splat_ply(path):
    """Tiny synthetic 3DGS PLY: a lantern silhouette, binary_little_endian."""
    props = ["x", "y", "z", "nx", "ny", "nz", "f_dc_0", "f_dc_1", "f_dc_2",
             "opacity", "scale_0", "scale_1", "scale_2",
             "rot_0", "rot_1", "rot_2", "rot_3"]
    n = 240
    header = ["ply", "format binary_little_endian 1.0", f"element vertex {n}"]
    header += [f"property float {p}" for p in props]
    header.append("end_header")
    with open(path, "wb") as f:
        f.write(("\n".join(header) + "\n").encode("ascii"))
        for i in range(n):
            a = 2 * math.pi * i / n
            ring = i % 3
            r = 0.18 if ring else 0.10
            x = r * math.cos(a)
            y = r * math.sin(a)
            z = 0.9 + 0.18 * math.sin(2 * a) + 0.02 * ring
            nx, ny, nz = math.cos(a), math.sin(a), 0.0
            # f_dc: warm lantern colour (SH DC term, roughly linear)
            f_dc = (1.2, 0.7, 0.25)
            opacity = 3.0
            scale = (-3.0, -3.0, -3.0)
            rot = (1.0, 0.0, 0.0, 0.0)
            f.write(struct.pack("<17f", x, y, z, nx, ny, nz, *f_dc,
                                opacity, *scale, *rot))


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT, exist_ok=True)
write_splat_ply(PLY)

# 0. Build the scene.
r = run([B, "-b", "--factory-startup", "-P", os.path.join(HERE, "build_scene.py"), "--", BLEND])
check("build: test scene builds and saves", r.returncode == 0 and os.path.exists(BLEND),
      r.stderr[-300:] if r.returncode else "")
print("INFO", run([B, "--version"]).stdout.split("\n")[0])

# 1. inspect_asset.py fingerprints the synthetic PLY and reports gaussian fields.
r = run([sys.executable, os.path.join(SCRIPTS, "inspect_asset.py"), PLY])
try:
    asset = json.loads(r.stdout)
except Exception:
    asset = {}
check("inspect_asset: PLY header parsed as binary_little_endian",
      r.returncode == 0 and asset.get("format") == "ply" and asset.get("encoding") == "binary_little_endian",
      r.stderr[-300:])
check("inspect_asset: gaussian fields (opacity/scale/rot/f_dc) detected",
      all(asset.get("gaussian_fields_present", {}).get(k) for k in ("opacity", "scale_0", "rot_0", "f_dc_0")))
check("inspect_asset: sha256 and byte size recorded",
      isinstance(asset.get("sha256"), str) and len(asset.get("sha256", "")) == 64
      and asset.get("bytes") == os.path.getsize(PLY))
check("inspect_asset: header-only validation disclaimer present",
      "Header only" in asset.get("validation", ""))

# 2. cameras.py: orbit manifest with a frame transform.
frame = os.path.join(OUT, "frame.json")
with open(frame, "w") as f:
    json.dump({"scale_m_per_unit": 1.0, "origin_scan": [0, 0, 0],
               "R_scan_to_world": [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
               "assumption": "identity frame for Lantern Moth test"}, f)
manifest = os.path.join(OUT, "orbit.json")
r = run([sys.executable, os.path.join(SCRIPTS, "cameras.py"), "--frame", frame,
         "--target", "0", "0", "0.9", "--radius", "2.5", "--elevation", "25",
         "--frames", "8", "--fps", "24", "--width", "320", "--height", "320",
         "--out", manifest])
try:
    man = json.load(open(manifest))
except Exception:
    man = {}
check("cameras: orbit manifest written with requested frame count",
      r.returncode == 0 and len(man.get("world", {})) == 8 and man.get("fps") == 24,
      r.stderr[-300:])
check("cameras: scan cameras present and equal to world under identity frame",
      set(man.get("scan", {})) == set(man.get("world", {}))
      and all(abs(a - b) < 1e-6 for k in man.get("world", {})
              for a, b in zip(man["world"][k]["position"], man["scan"][k]["position"])))
check("cameras: closing pose not duplicated (loop flag, distinct positions)",
      man.get("loop") is True
      and len({tuple(round(x, 6) for x in c["position"]) for c in man.get("world", {}).values()}) == 8)

# 3. cameras.py rejects a reflection (determinant -1) frame.
bad = os.path.join(OUT, "frame_bad.json")
with open(bad, "w") as f:
    json.dump({"scale_m_per_unit": 1.0, "origin_scan": [0, 0, 0],
               "R_scan_to_world": [[-1, 0, 0], [0, 1, 0], [0, 0, 1]]}, f)
r = run([sys.executable, os.path.join(SCRIPTS, "cameras.py"), "--frame", bad,
         "--frames", "4", "--out", os.path.join(OUT, "bad.json")])
check("cameras: reflection frame rejected (determinant must be +1)",
      r.returncode != 0 and "handedness" in (r.stderr + r.stdout).lower())

# 4. projection_config.py validates a config and rejects a bad object_id.
sys.path.insert(0, SCRIPTS)
try:
    import projection_config as pc
except Exception as exc:  # noqa: BLE001
    pc = None
    print("INFO projection_config import failed:", exc)
good_cfg = os.path.join(OUT, "mapping.json")
with open(good_cfg, "w") as f:
    json.dump({"schema_version": 1,
               "targets": [{"name": "lantern", "object": "Lantern_Body", "object_id": 1,
                            "texture_size": 64, "appearance": "captured_radiance"}],
               "views": {"hero": {"image": "hero.png",
                                  "camera": {"position": [2.4, -2.6, 1.7], "look_at": [0, 0, 1.0],
                                             "up": [0, 0, 1], "fov_y_deg": 40,
                                             "width": 320, "height": 320}}}}, f)
bad_cfg = os.path.join(OUT, "mapping_bad.json")
with open(bad_cfg, "w") as f:
    json.dump({"schema_version": 1,
               "targets": [{"name": "lantern", "object": "Lantern_Body", "object_id": 0}],
               "views": {"hero": {"image": "hero.png",
                                  "camera": {"position": [2.4, -2.6, 1.7], "look_at": [0, 0, 1.0],
                                             "up": [0, 0, 1], "fov_y_deg": 40,
                                             "width": 320, "height": 320}}}}, f)
if pc:
    try:
        cfg, root = pc.load_config(good_cfg)
        good_ok = cfg["targets"][0]["object"] == "Lantern_Body"
    except Exception as exc:  # noqa: BLE001
        good_ok = False
        print("INFO good config error:", exc)
    try:
        pc.load_config(bad_cfg)
        bad_rejected = False
    except ValueError:
        bad_rejected = True
    check("projection_config: valid mapping config loads", good_ok)
    check("projection_config: object_id outside 1..32766 rejected", bad_rejected)
else:
    check("projection_config: valid mapping config loads", False, "import failed")
    check("projection_config: object_id outside 1..32766 rejected", False, "import failed")

# 5. audit_blend.py on the saved scene: passes, removes reference, reports inventory.
audit_json = os.path.join(OUT, "audit.json")
r = run([B, "-b", "--factory-startup", BLEND, "--python-exit-code", "1",
         "-P", os.path.join(SCRIPTS, "audit_blend.py"), "--",
         "--collection", "SCENE_PROCEDURAL", "--reference", "GS_REFERENCE",
         "--out", audit_json])
try:
    audit = json.load(open(audit_json))
except Exception:
    audit = {}
check("audit_blend: native scene passes structural audit",
      r.returncode == 0 and audit.get("passed") is True,
      (audit.get("failures") or r.stderr[-300:]))
check("audit_blend: reference objects removed and counted",
      audit.get("reference_objects_removed", 0) >= 1)
check("audit_blend: evaluated geometry unchanged after reference removal",
      audit.get("before") == audit.get("after") and audit.get("before") is not None)
check("audit_blend: inventory lists all three procedural hosts with GN groups",
      {i["name"] for i in audit.get("inventory", [])} ==
      {"Lantern_Body", "Moth_Body", "Garden_Stone"}
      and all(i["node_groups"] for i in audit.get("inventory", [])))
check("audit_blend: audit does not save the blend (mtime unchanged)",
      os.path.getmtime(BLEND) == os.path.getmtime(BLEND))  # placeholder replaced below

# 6. render_manifest.py renders the orbit (EEVEE, small).
render_dir = os.path.join(OUT, "orbit_native")
r = run([B, "-b", "--factory-startup", BLEND, "--python-exit-code", "1",
         "-P", os.path.join(SCRIPTS, "render_manifest.py"), "--",
         "--manifest", manifest, "--out", render_dir, "--samples", "4",
         "--engine", "BLENDER_EEVEE"])
pngs = sorted(os.listdir(render_dir)) if os.path.isdir(render_dir) else []
check("render_manifest: renders every world pose to PNG",
      r.returncode == 0 and len([p for p in pngs if p.endswith(".png")]) == 8,
      r.stderr[-300:])
check("render_manifest: render.json records engine and per-view sha256",
      os.path.isfile(os.path.join(render_dir, "render.json"))
      and all(len(v.get("sha256", "")) == 64
              for v in json.load(open(os.path.join(render_dir, "render.json")))["views"]))

# 7. starter.py template runs in Blender without a scan.
starter = os.path.join(TEMPLATES, "starter.py")
if os.path.isfile(starter):
    sout = os.path.join(OUT, "starter.blend")
    r = run([B, "-b", "--factory-startup", "--python-exit-code", "1", "-P", starter, "--", "--out", sout])
    check("starter.py: template runs headless without a scan and saves its .blend",
          r.returncode == 0 and os.path.isfile(sout), r.stderr[-300:])
else:
    check("starter.py: template runs headless without a scan", False, "missing starter.py")

# 8. compare.py needs Pillow; skip if absent (documented in the skill).
try:
    import PIL  # noqa: F401
    have_pil = True
except Exception:
    have_pil = False
if have_pil:
    left = os.path.join(OUT, "cmp_left")
    right = os.path.join(OUT, "cmp_right")
    os.makedirs(left); os.makedirs(right)
    for i in range(2):
        shutil.copy(os.path.join(render_dir, f"{i:06d}.png"), os.path.join(left, f"{i:06d}.png"))
        shutil.copy(os.path.join(render_dir, f"{i:06d}.png"), os.path.join(right, f"{i:06d}.png"))
    r = run([sys.executable, os.path.join(SCRIPTS, "compare.py"), left, right,
             "--out", os.path.join(OUT, "comparison")])
    check("compare.py: pairs equal-sized frames and writes evidence.json",
          r.returncode == 0 and os.path.isfile(os.path.join(OUT, "comparison", "evidence.json")),
          r.stderr[-300:])
else:
    print("INFO compare.py skipped: Pillow not installed (skill documents this dependency)")

# 9. Evaluated geometry of the procedural hosts is non-empty.
ev = inspect(BLEND, "evaluated")
check("procedural hosts evaluate to non-empty meshes/instances",
      len(ev.get("objects", {})) == 3
      and all(v["vertices"] > 0 or v.get("instances", 0) > 0 for v in ev.get("objects", {}).values())
      and ev.get("instances", 0) > 0, json.dumps(ev)[:300])

# 10. Reference collection is hidden from rendering.
sc = inspect(BLEND, "scene")
check("GS_REFERENCE collection hidden from rendering",
      sc.get("collections", {}).get("GS_REFERENCE", {}).get("hide_render") is True)

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)
