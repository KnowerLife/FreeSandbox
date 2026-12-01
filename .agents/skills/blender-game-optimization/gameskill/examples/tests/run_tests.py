#!/usr/bin/env python3
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

BLENDER = os.environ.get("BLENDER", "blender")
EX = Path(__file__).resolve().parent.parent  # gameskill/examples
ROOT = EX.parent.parent

if (ROOT / "SKILL.md").exists():
    SCRIPTS = ROOT / "scripts"
    SKILL_MD = ROOT / "SKILL.md"
else:
    SCRIPTS = ROOT / "upstream" / "scripts"
    SKILL_MD = ROOT / "upstream" / "SKILL.md"

passed = 0
failed = 0
failures = []


def check(name, condition, detail=""):
    global passed, failed
    if condition:
        passed += 1
        print(f"PASS {name}")
    else:
        failed += 1
        failures.append((name, detail))
        print(f"FAIL {name}: {detail}")


def blender_json(blend, script, args, timeout=300):
    cmd = [BLENDER, "-b", str(blend), "--factory-startup", "-P", str(script), "--", *args]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    output = proc.stdout + proc.stderr
    for line in output.splitlines():
        if line.startswith("@@JSON@@"):
            try:
                return json.loads(line[len("@@JSON@@"):]), proc.returncode, output[-2000:]
            except json.JSONDecodeError:
                return None, proc.returncode, output[-2000:]
    return None, proc.returncode, output[-2000:]


def run_inline_blender(blend, code, timeout=300):
    with tempfile.NamedTemporaryFile(mode='w', suffix='.py', delete=False) as f:
        f.write(code)
        tmp_path = f.name
    try:
        cmd = [BLENDER, "-b", str(blend), "--factory-startup", "-P", tmp_path]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        output = proc.stdout + proc.stderr
        for line in output.splitlines():
            if line.startswith("@@JSON@@"):
                try:
                    return json.loads(line[len("@@JSON@@"):]), proc.returncode, output[-2000:]
                except json.JSONDecodeError:
                    return None, proc.returncode, output[-2000:]
        return None, proc.returncode, output[-2000:]
    finally:
        os.unlink(tmp_path)


def main():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        scene_blend = tmp / "scene.blend"

        # Build scene
        build_script = EX / "tests" / "build_scene.py"
        cmd = [BLENDER, "-b", "--factory-startup", "-P", str(build_script), "--", str(scene_blend)]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        if proc.returncode != 0 or not scene_blend.exists():  # Blender exits 0 on script errors
            print(f"FAIL build_scene: {proc.stdout[-2000:]}{proc.stderr[-2000:]}")
            sys.exit(1)

        mesh_stats_script = SCRIPTS / "mesh_stats.py"
        make_lods_script = SCRIPTS / "make_lods.py"

        # (a) mesh_stats reports the prop
        result, rc, tail = blender_json(scene_blend, mesh_stats_script, ["--objects", "SM_LanternPost"])
        if result and result.get("ok"):
            prop_data = result["objects"]["SM_LanternPost"]
            tris = prop_data["tris"]
            # count the triangles ourselves inside Blender and compare exactly
            own, _, _ = run_inline_blender(scene_blend, (
                "import bpy, json\n"
                "ob = bpy.data.objects['SM_LanternPost']\n"
                "eo = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())\n"
                "me = eo.to_mesh(); me.calc_loop_triangles()\n"
                "print('@@JSON@@' + json.dumps({'tris': len(me.loop_triangles)}))\n"))
            own_tris = (own or {}).get("tris")
            check("mesh_stats reports the prop",
                  tris == own_tris and tris >= 2332 and result.get("kind") == "prop",
                  f"tris={tris}, kind={result.get('kind')}")
            prop_tris = tris
        else:
            check("mesh_stats reports the prop", False, f"rc={rc}, tail={tail}")
            prop_tris = 0

        # (b) draw calls follow material slots
        if result and result.get("ok"):
            check("draw calls follow material slots",
                  result.get("draw_calls_est") == 3 and result.get("unique_materials") == 3,
                  f"draw_calls_est={result.get('draw_calls_est')}, unique_materials={result.get('unique_materials')}")
        else:
            check("draw calls follow material slots", False, "no result")

        # (c) texture VRAM matches the skill's table
        if result and result.get("ok"):
            textures = {t["name"]: t["mb"] for t in result.get("textures", [])}
            iron_ok = abs(textures.get("T_Iron_2k", 0) - 21.3) < 0.1
            glass_ok = abs(textures.get("T_Glass_1k", 0) - 5.3) < 0.1
            skill_text = SKILL_MD.read_text()
            skill_ok = "2k = 21 MB" in skill_text and "1k = 5.3 MB" in skill_text
            check("texture VRAM matches the skill's table",
                  iron_ok and glass_ok and skill_ok,
                  f"iron={textures.get('T_Iron_2k')}, glass={textures.get('T_Glass_1k')}, skill_ok={skill_ok}")
        else:
            check("texture VRAM matches the skill's table", False, "no result")

        # (d) mobile budget flags the prop
        result_mobile, rc_mobile, tail_mobile = blender_json(
            scene_blend, mesh_stats_script, ["--objects", "SM_LanternPost", "--budget", "mobile"])
        if result_mobile and result_mobile.get("ok"):
            budget = result_mobile["budget"]
            over = budget.get("over", [])
            has_materials = any(o.startswith("materials 3 > 2") for o in over)
            has_tex = any("textures > 1024px" in o and "T_Iron_2k" in o and "T_Glass_1k" not in o for o in over)
            has_tris = any(o.startswith("tris") for o in over)
            expected_tris = prop_tris > 3000
            check("mobile budget flags the prop",
                  budget.get("pass") == False and has_materials and has_tex and has_tris == expected_tris,
                  f"pass={budget.get('pass')}, over={over}, prop_tris={prop_tris}")
        else:
            check("mobile budget flags the prop", False, f"rc={rc_mobile}, tail={tail_mobile}")

        # (e) web budget: prop over only on materials
        result_web, rc_web, tail_web = blender_json(
            scene_blend, mesh_stats_script, ["--objects", "SM_LanternPost", "--budget", "web"])
        if result_web and result_web.get("ok"):
            over = result_web["budget"].get("over", [])
            only_materials = len(over) == 1 and over[0].startswith("materials 3 > 2")
            check("web budget: prop over only on materials", only_materials, f"over={over}")
        else:
            check("web budget: prop over only on materials", False, f"rc={rc_web}, tail={tail_web}")

        # (f) character detected from the armature
        result_char, rc_char, tail_char = blender_json(
            scene_blend, mesh_stats_script, ["--objects", "Critter", "--budget", "mobile"])
        if result_char and result_char.get("ok"):
            over = result_char["budget"].get("over", [])
            has_bones = any("bones 80 > 75" in o for o in over)
            check("character detected from the armature",
                  result_char.get("kind") == "character" and result_char.get("bones") == 80 and has_bones,
                  f"kind={result_char.get('kind')}, bones={result_char.get('bones')}, over={over}")
        else:
            check("character detected from the armature", False, f"rc={rc_char}, tail={tail_char}")

        result_char_web, rc_char_web, tail_char_web = blender_json(
            scene_blend, mesh_stats_script, ["--objects", "Critter", "--budget", "web"])
        if result_char_web and result_char_web.get("ok"):
            over = result_char_web["budget"].get("over", [])
            no_bones = not any("bones" in o for o in over)
            check("character web budget: no bones item", no_bones, f"over={over}")
        else:
            check("character web budget: no bones item", False, f"rc={rc_char_web}, tail={tail_char_web}")

        # (g) modifiers are evaluated before counting
        result_crate, rc_crate, tail_crate = blender_json(
            scene_blend, mesh_stats_script, ["--objects", "SM_Crate_Sub"])
        if result_crate and result_crate.get("ok"):
            crate_data = result_crate["objects"]["SM_Crate_Sub"]
            check("modifiers are evaluated before counting",
                  crate_data["tris"] == 192 and "SUBSURF" in crate_data["modifiers"],
                  f"tris={crate_data['tris']}, modifiers={crate_data['modifiers']}")
        else:
            check("modifiers are evaluated before counting", False, f"rc={rc_crate}, tail={tail_crate}")

        # (h) LOD chain halves triangles
        lods_blend = tmp / "lods.blend"
        result_lods, rc_lods, tail_lods = blender_json(
            scene_blend, make_lods_script,
            ["--objects", "SM_LanternPost", "--cleanup", "--rename", "--save", str(lods_blend)])
        if result_lods and result_lods.get("ok"):
            lod_data = result_lods["lods"].get("SM_LanternPost_LOD0", {})
            cleanup_ok = lod_data.get("cleanup_removed_verts") == 26
            lod0_tris = lod_data.get("LOD0", 0)
            ratios_ok = True
            for i, expected_ratio in enumerate([0.5, 0.25, 0.125], start=1):
                lod_tris = lod_data.get(f"LOD{i}", 0)
                if lod0_tris > 0:
                    actual_ratio = lod_tris / lod0_tris
                    if abs(actual_ratio - expected_ratio) > 0.04:
                        ratios_ok = False
                        break
                else:
                    ratios_ok = False
                    break
            check("LOD chain halves triangles",
                  cleanup_ok and ratios_ok and lod0_tris > 0,
                  f"cleanup={lod_data.get('cleanup_removed_verts')}, LOD0={lod0_tris}, "
                  f"LOD1={lod_data.get('LOD1')}, LOD2={lod_data.get('LOD2')}, LOD3={lod_data.get('LOD3')}")
        else:
            check("LOD chain halves triangles", False, f"rc={rc_lods}, tail={tail_lods}")

        # (i) LODs are hidden, named, and keep materials and bounds
        inline_code = '''
import bpy
import json
from mathutils import Vector

result = {}
for i in range(4):
    name = f"SM_LanternPost_LOD{i}"
    obj = bpy.data.objects.get(name)
    if obj is None:
        result[name] = {"missing": True}
        continue
    mat_names = [ms.name for ms in obj.material_slots]
    bbox_corners = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    min_co = [min(c[i] for c in bbox_corners) for i in range(3)]
    max_co = [max(c[i] for c in bbox_corners) for i in range(3)]
    result[name] = {
        "hide_render": obj.hide_render,
        "hidden": obj.hide_get(),
        "materials": mat_names,
        "bbox_min": min_co,
        "bbox_max": max_co,
        "verts": len(obj.data.vertices),
    }
print("@@JSON@@" + json.dumps(result))
'''
        lod_info, rc_info, tail_info = run_inline_blender(lods_blend, inline_code)
        if lod_info:
            lod0 = lod_info.get("SM_LanternPost_LOD0", {})
            hidden_ok = all(
                lod_info.get(f"SM_LanternPost_LOD{i}", {}).get("hide_render") == True
                for i in range(1, 4)
            )
            lod0_hidden_ok = lod0.get("hide_render") == False
            mats_ok = all(
                lod_info.get(f"SM_LanternPost_LOD{i}", {}).get("materials") == lod0.get("materials")
                for i in range(1, 4)
            )
            bbox_ok = True
            lod0_min = lod0.get("bbox_min")
            lod0_max = lod0.get("bbox_max")
            if lod0_min and lod0_max:
                lod0_extent = [lod0_max[i] - lod0_min[i] for i in range(3)]
                for i in range(1, 4):
                    lod_min = lod_info.get(f"SM_LanternPost_LOD{i}", {}).get("bbox_min")
                    lod_max = lod_info.get(f"SM_LanternPost_LOD{i}", {}).get("bbox_max")
                    if lod_min and lod_max:
                        lod_extent = [lod_max[j] - lod_min[j] for j in range(3)]
                        for j in range(3):
                            if lod0_extent[j] > 0.001:
                                if abs(lod_extent[j] - lod0_extent[j]) / lod0_extent[j] > 0.05:
                                    bbox_ok = False
                                    break
                    else:
                        bbox_ok = False
                    if not bbox_ok:
                        break
            check("LODs are hidden, named, and keep materials and bounds",
                  hidden_ok and lod0_hidden_ok and mats_ok and bbox_ok,
                  f"lod_info={lod_info}")
        else:
            check("LODs are hidden, named, and keep materials and bounds", False, f"rc={rc_info}, tail={tail_info}")

        # (j) unapplied modifiers are baked into the LODs
        result_crate_lods, rc_crate_lods, tail_crate_lods = blender_json(
            scene_blend, make_lods_script,
            ["--objects", "SM_Crate_Sub", "--ratios", "0.5"])
        if result_crate_lods and result_crate_lods.get("ok"):
            crate_lod = result_crate_lods["lods"].get("SM_Crate_Sub", {})  # no --rename: keyed by the source name
            lod0 = crate_lod.get("LOD0", 0)
            lod1 = crate_lod.get("LOD1", 0)
            check("unapplied modifiers are baked into the LODs",
                  lod0 == 192 and 80 <= lod1 <= 112,
                  f"LOD0={lod0}, LOD1={lod1}")
        else:
            check("unapplied modifiers are baked into the LODs", False, f"rc={rc_crate_lods}, tail={tail_crate_lods}")

        # (k) custom ratios
        result_critter_lods, rc_critter_lods, tail_critter_lods = blender_json(
            scene_blend, make_lods_script,
            ["--objects", "Critter", "--ratios", "0.5", "0.2"])
        if result_critter_lods and result_critter_lods.get("ok"):
            critter_lod = result_critter_lods["lods"].get("Critter", {})
            keys = set(critter_lod.keys())
            expected_keys = {"LOD0", "LOD1", "LOD2"}
            lod0 = critter_lod.get("LOD0", 0)
            lod2 = critter_lod.get("LOD2", 0)
            ratio_ok = lod0 > 0 and abs(lod2 / lod0 - 0.2) < 0.04
            check("custom ratios",
                  keys == expected_keys and ratio_ok,
                  f"keys={keys}, LOD0={lod0}, LOD2={lod2}")
        else:
            check("custom ratios", False, f"rc={rc_critter_lods}, tail={tail_critter_lods}")

        # (l) missing object fails cleanly
        result_missing, rc_missing, tail_missing = blender_json(
            scene_blend, mesh_stats_script, ["--objects", "Nope"])
        missing_ok = rc_missing == 1 and result_missing and result_missing.get("ok") == False
        missing_msg_ok = missing_ok and "not found" in str(result_missing.get("error", "")).lower()
        check("missing object fails cleanly", missing_msg_ok,
              f"rc={rc_missing}, result={result_missing}")

    print(f"RESULT {passed}/{passed + failed}")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
