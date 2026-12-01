#!/usr/bin/env python3
"""GameSkill example: a 1.3M-triangle generated rock taken to a 20k web budget with the shipped
make_lods.py, and the classic failure (an unwelded triangle soup) caught and fixed with --cleanup."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

BLENDER = os.environ.get("BLENDER", "blender")
TESTS = Path(__file__).resolve().parent
ROOT = TESTS.parent.parent.parent
SCRIPTS = ROOT / "scripts" if (ROOT / "SKILL.md").exists() else ROOT / "upstream" / "scripts"
TARGET = 20000
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    if ok:
        passed += 1
        print(f"PASS {name}")
    else:
        failed += 1
        print(f"FAIL {name}: {detail}")


def blender(args, blend=None, timeout=900):
    cmd = [BLENDER, "-b"] + ([str(blend)] if blend else []) + ["--factory-startup", "-P", *args]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    for line in (p.stdout + p.stderr).splitlines():
        if line.startswith("@@JSON@@"):
            return json.loads(line[8:])
    return {"ok": False, "tail": (p.stdout + p.stderr)[-1500:]}


with tempfile.TemporaryDirectory() as td:
    td = Path(td)
    dense = td / "dense.blend"
    blender([str(TESTS / "build_dense.py"), "--", str(dense)])
    if not dense.exists():
        print("FAIL build the dense rock: no .blend written")
        sys.exit(1)

    st = blender([str(SCRIPTS / "mesh_stats.py"), "--", "--objects", "SM_GenRock", "--budget", "web"], dense)
    src_tris = (st.get("objects") or {}).get("SM_GenRock", {}).get("tris", 0)
    over = (st.get("budget") or {}).get("over", [])
    check("mesh_stats: the generated rock has over 1M triangles and fails the web budget on tris",
          src_tris > 1_000_000 and any(o.startswith("tris") for o in over), f"tris={src_tris}, over={over}")

    ratio = TARGET / max(src_tris, 1)
    welded = td / "welded.blend"
    r = blender([str(SCRIPTS / "make_lods.py"), "--", "--objects", "SM_GenRock", "--ratios", f"{ratio:.6f}",
                 "--save", str(welded)], dense)
    lod1 = (r.get("lods") or {}).get("SM_GenRock", {}).get("LOD1", 0)
    check("make_lods: one ratio takes it to the 20k budget (over 98% of triangles removed)",
          0.95 * TARGET <= lod1 <= TARGET, f"ratio={ratio:.6f}, LOD1={lod1}, {r.get('tail', '')}")

    m = blender([str(TESTS / "measure_dense.py"), "--", "SM_GenRock", "SM_GenRock_LOD1"], welded)
    print(f"# welded LOD1: {m}")
    check("shape kept: bounds within 1% of the diagonal", m.get("bound_err_rel", 1) < 0.01, str(m))
    check("shape kept: mean surface distance under 0.2% of the diagonal", m.get("mean_dist_rel", 1) < 0.002, str(m))
    check("shape kept: worst sampled point under 1.5% of the diagonal", m.get("max_dist_rel", 1) < 0.015, str(m))
    check("still closed: no open edges after decimation", m.get("open_edges", -1) == 0, str(m))

    soup = td / "soup.blend"
    r = blender([str(SCRIPTS / "make_lods.py"), "--", "--objects", "SM_GenRock_Soup", "--ratios", f"{ratio:.6f}",
                 "--save", str(soup)], dense)
    s1 = (r.get("lods") or {}).get("SM_GenRock_Soup", {}).get("LOD1", 0)
    ms = blender([str(TESTS / "measure_dense.py"), "--", "SM_GenRock_Soup", "SM_GenRock_Soup_LOD1"], soup)
    print(f"# soup LOD1 without --cleanup: tris={s1} {ms}")
    check("failure caught: an unwelded triangle soup decimated without --cleanup breaks (holes: open edges and the surface drifts over 1%)",
          s1 > TARGET or (ms.get("open_edges", 0) > 0 and ms.get("mean_dist_rel", 0) > 0.01), f"LOD1={s1}, {ms}")

    fixed = td / "fixed.blend"
    r = blender([str(SCRIPTS / "make_lods.py"), "--", "--objects", "SM_GenRock_Soup", "--cleanup", "--ratios",
                 f"{ratio:.6f}", "--save", str(fixed)], dense)
    rec = (r.get("lods") or {}).get("SM_GenRock_Soup", {})
    mf = blender([str(TESTS / "measure_dense.py"), "--", "SM_GenRock_Soup", "SM_GenRock_Soup_LOD1"], fixed)
    print(f"# soup with --cleanup: {rec} {mf}")
    check("fix: --cleanup welds the soup first, then it lands in budget, keeps its shape and stays closed",
          rec.get("cleanup_removed_verts", 0) > 1_000_000 and 0.95 * TARGET <= rec.get("LOD1", 0) <= TARGET
          and mf.get("open_edges", -1) == 0 and mf.get("mean_dist_rel", 1) < 0.002, f"{rec}, {mf}")

print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)
