"""Run the scenario-godot-vfx workflow (SKILL.md steps 1-8) on a scratch Godot 4.7 project and check the
numbers the skill states. Needs GODOT=<godot 4.7.2 binary> and a display (run under xvfb-run on Linux).

The skill needs its sibling scenario-godot-expert (gd_env, gd_run, gd_review, agentkit). Those files are
in this download under upstream-support/; setup_kit.layout() puts both skills side by side."""
import json, os, shutil, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import setup_kit  # noqa: E402

setup_kit.layout()
OUT = HERE.parent / "out"
os.environ.setdefault("GD_LOCK_DIR", str(OUT / "locks"))
import gd_env, gd_run, gd_vfx  # noqa: E402

passed = failed = 0
def check(name, ok, detail=""):
    global passed, failed
    if ok: passed += 1
    else: failed += 1
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)

def res(r):
    return r.get("result") or {}

P = OUT / "P"
if P.exists():
    shutil.rmtree(P)
gd_env.new_project(P, template="3d", isolate_user=True)
pg = (P / "project.godot").read_text()
check("new 3D project writes Jolt and the renderer into project.godot", 'physics_engine="Jolt Physics"' in pg and "rendering_method" in pg)
inst = gd_vfx.install(P)
check("install copies tooling to addons/agentkit/vfx and shaders/runtime to res://vfx",
      inst["ok"] and any(c.startswith("vfx/shaders/") for c in inst["copied"]) and any(c.startswith("vfx/runtime/") for c in inst["copied"]),
      f'{len(inst["copied"])} files')
gd_run.import_project(P)
r = gd_run.run_script(P, "res://addons/agentkit/vfx/vfx_selftest.gd:compile")
check("compile: 0 errors over 10 scripts", r["ok"] and res(r).get("checked") == 10 and not res(r).get("failed"), f'checked {res(r).get("checked")}')

totals = {}
for t in ("high", "mobile", "low"):
    r = gd_vfx.build(P, t)
    files = [f"explosion_{t}", f"impact_{t}", f"fireball_{t}", f"shot_{t}", f"burst_stage_{t}"]
    have = all((P / "vfx" / f"{f}.tscn").exists() for f in files)
    check(f"build {t}: ok, no captured errors, 5 scenes saved", r["ok"] and res(r).get("captured_error_count") == 0 and have)
gd_run.import_project(P)
for t in ("high", "mobile", "low"):
    r = gd_vfx.audit(P, f"res://vfx/explosion_{t}.tscn", t)
    c = res(r).get("counts", {})
    totals[t] = res(r).get("totals", {})
    check(f"audit explosion_{t}: 0 errors", r["ok"] and c.get("error") == 0, f'{c.get("warn")} warnings: {sorted(set(res(r).get("ids", [])))}')
    r = gd_vfx.audit(P, f"res://vfx/explosion_{t}.tscn", t, level=f"res://vfx/burst_stage_{t}.tscn")
    ids = res(r).get("ids", [])
    check(f"audit explosion_{t} inside its stage: the no_collider warning goes away", r["ok"] and "no_collider" not in ids, f"ids {sorted(set(ids))}")
hi, mo, lo = totals["high"], totals["mobile"], totals["low"]
check("tiers lower amount instead of amount_ratio: high > mobile > low", hi["amount"] > mo["amount"] > lo["amount"], f'{hi["amount"]} / {mo["amount"]} / {lo["amount"]}')
check("low tier drops decal, light and sub-emitter", lo["decals"] == 0 and lo["lights"] == 0 and lo["sub_emitters"] == 0, json.dumps(lo))
check("high tier has the debris smoke sub-emitter", hi["sub_emitters"] == 1, json.dumps(hi))

r = gd_run.run_script(P, "res://addons/agentkit/vfx/vfx_jobs.gd:broken")
r = gd_vfx.audit(P, "res://vfx/broken.tscn", "high")
c = res(r).get("counts", {})
n = sum(c.values()) if c else 0
check("audit catches the classic mistakes in broken.tscn: 21 findings, 4 errors (SKILL step 3)", n == 21 and c.get("error") == 4, json.dumps(c))
ids = set(res(r).get("ids", []))
for need in ("preprocess_one_shot", "amount_ratio", "shadow_on_glow"):
    check(f"broken.tscn: audit reports {need}", need in ids)

r = gd_run.run_script(P, "res://addons/agentkit/vfx/vfx_selftest.gd:juice")
j = res(r)
check("hit-stop sets time_scale 0.05 and restores 1.0", j.get("scale_during") == 0.05 and j.get("single_restored") is True)
check("overlapping hit-stops hold the lowest scale (0.02) with no early restore", j.get("overlap_min_scale") == 0.02 and j.get("overlap_early_restore") is False and j.get("overlap_restored_ms", -1) > 0, f'restored at {j.get("overlap_restored_ms")} ms (procedures: 207)')
check("shake stays within 0.30 x 0.22 m and ends at exactly 0", j.get("shake_max_h", 9) <= 0.30 and j.get("shake_max_v", 9) <= 0.22 and j.get("shake_end_offset") == [0.0, 0.0], f'max {j.get("shake_max_h"):.3f} x {j.get("shake_max_v"):.3f} m, {j.get("shake_ms")} ms')

r = gd_run.run_script(P, "res://addons/agentkit/vfx/vfx_selftest.gd:lifecycle", headless=False, timeout=180)
l = res(r)
check("5 spawned explosions free themselves: node count back to baseline", r["ok"] and l.get("after_nodes") == l.get("baseline_nodes") and l.get("done_signals") == 5, f'{l.get("baseline_nodes")} -> peak {l.get("peak_nodes")} -> {l.get("after_nodes")}')
r = gd_run.run_script(P, "res://addons/agentkit/vfx/vfx_selftest.gd:projectile", headless=False, timeout=180)
p = res(r)
hits = p.get("hits", [])
check("fireball: one ray hit on the wall, explosion spawned, fireball freed", r["ok"] and len(hits) == 1 and hits[0]["collider"] == "Wall" and p.get("explosion_seen") and p.get("fireball_freed_frame", -1) > 0, f'hit at frame {p.get("hit_frame")}, freed at {p.get("fireball_freed_frame")}')
r = gd_run.run_script(P, "res://addons/agentkit/vfx/vfx_selftest.gd:frequency", args={"frequency": 4.0, "seconds": 2.0, "fixed_fps": 60}, headless=False, extra_args=["--fixed-fps", "60"], timeout=180)
f = res(r)
blobs = gd_vfx.count_blobs(f["image"]) if f.get("image") else {"count": 0, "x": []}
xs = blobs["x"]
gaps = [round((b - a) * f.get("metres_per_px", 0), 3) for a, b in zip(xs, xs[1:])]
check("sub_emitter_frequency is Hz: at 4 Hz the dots are about 0.25 m apart, not 1 dot", blobs["count"] > 1 and gaps and min(gaps) > 0.2 and min(gaps) < 0.3, f'{blobs["count"]} dots (8 if every emission landed; procedures saw 7), gaps {gaps}')
check("sub-emitter cap formula: 8 debris x 30 Hz x 0.5 s = 120", gd_vfx.subemitter_cap(8, "constant", frequency_hz=30, child_lifetime=0.5) == 120)
check("tunnel step = speed / fixed_fps (default 30): 12 m/s moves 0.4 m per step", abs(gd_vfx.tunnel_step(12, 30) - 0.4) < 1e-9)

r = gd_vfx.fit_aabb(P, "res://vfx/burst_stage_high.tscn", node="Explosion", play_method="Explosion:play")
rows = res(r).get("emitters") or res(r).get("rows") or []
bad = [row.get("emitter") for row in rows if not row.get("old_encloses_live")]
check("fit_aabb in the stage: every emitter's saved visibility_aabb encloses the live particles", r["ok"] and rows and not bad, f"{len(rows)} emitters, outside: {bad}")

r = gd_vfx.to_cpu(P, "res://vfx/explosion_high.tscn", "res://vfx/explosion_high_cpu.tscn")
lost = {x["emitter"]: x["lost"] for x in res(r).get("lost", [])}
check("to_cpu twin lists what it lost: Debris sub-emitter + collision, Sparks collision", r["ok"] and any("sub" in s for s in lost.get("Debris", [])) and any("collision" in s for s in lost.get("Sparks", [])), json.dumps(lost))

times = [0.03, 0.1, 0.2, 0.35, 0.6, 1.0, 1.5, 2.2]
r = gd_vfx.timeline(P, "res://vfx/burst_stage_high.tscn", times=times, trigger="none", extra={"play_method": "Explosion:play", "aabb_check": True})
imgs = res(r).get("images", [])
GATE = {"all_black", "all_white", "uniform"}  # SKILL step 5 gate; other flags are printed as INFO
flags = {Path(k).name: sorted(GATE & set(v.get("flags") or [])) for k, v in r.get("checks", {}).items() if GATE & set(v.get("flags") or [])}
other = {Path(k).name: v.get("flags") for k, v in r.get("checks", {}).items() if v.get("flags")}
print(f"INFO renderer {res(r).get('renderer')}, frame flags {other}")
check("timeline: 8 frames at exact times, none all-black, all-white or uniform", r["ok"] and len(imgs) == 8 and not flags, f"flags {flags}")
outside = res(r).get("aabb_outside") or res(r).get("aabb_check") or []
check("timeline aabb_check reports nothing outside", not outside, json.dumps(outside)[:200])
if r.get("contact_sheet"):
    sheet = r["contact_sheet"] if isinstance(r["contact_sheet"], str) else r["contact_sheet"].get("path")
    shutil.copy(sheet, OUT / "contact_sheet.png")
print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)
