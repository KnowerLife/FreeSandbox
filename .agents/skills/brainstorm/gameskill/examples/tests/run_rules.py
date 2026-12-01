#!/usr/bin/env python3
"""Checks the brainstorm skill's rules (brainstorm.py) on the fixtures."""
import os, sys, tempfile

EX = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, EX)
import brainstorm as b  # noqa: E402

passed = total = 0


def check(name, ok, detail=""):
    global passed, total
    total += 1
    passed += bool(ok)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f": {detail}"))


def fx(name):
    return open(os.path.join(EX, "fixtures", name), encoding="utf-8").read()


s = b.resolve({})
check("no settings block: documented defaults (minimal, solo, collaborative, terse)",
      [s["workflow"], s["review_mode"], s["automation"], s["docs.density"]] == ["minimal", "solo", "collaborative", "terse"], s)
check("no settings block: says the settings were not read", s["settings_read"] is False)
check("--review typed after the skill name overrides review_mode", b.resolve({"review_mode": "lean"}, "roguelike --review full")["review_mode"] == "full")

p = b.plan(s)
check("minimal: Lean Brief flow writes design/game-brief.md", p["flow"] == "lean-brief" and p["writes"] == "design/game-brief.md", p)
check("minimal: no director gates and references/full-concept.md not loaded", p["gates"] == [] and not p["loads_full_concept"])
check("minimal: never writes design/gdd/game-concept.md", "game-concept" not in p["writes"])
pf = b.plan(b.resolve({"workflow": "standard"}))
check("standard: follows references/full-concept.md and writes design/gdd/game-concept.md",
      pf["loads_full_concept"] and pf["writes"] == "design/gdd/game-concept.md")
check("standard: gate files are the lower-case gate ids", pf["gates"] == [
    ".claude/docs/director-gates/cd-pillars.md", ".claude/docs/director-gates/ad-concept-visual.md",
    ".claude/docs/director-gates/td-feasibility.md", ".claude/docs/director-gates/pr-scope.md"], pf["gates"])
gate_dir = None
for cand in [os.path.join(EX, "..", "..", "upstream-support"), os.path.join(EX, "..", "..", "support")]:
    if os.path.isdir(cand):
        gate_dir = cand
missing = [g for g in pf["gates"] if not os.path.isfile(os.path.join(gate_dir or "", g))]
check("every gate file the full flow hands to a director ships in upstream-support", not missing, missing)

check("step 1: 2 or 3 one-line concepts pass", b.check_concepts(["Glide-and-glow garden run", "Lantern delivery roguelite"]) == [])
check("step 1: 1 or 4 concepts are rejected", b.check_concepts(["one"]) and b.check_concepts(["a", "b", "c", "d"]))

ok = b.parse_brief(fx("brief_ok.md"))
check("filled brief: working title and all six required fields present", b.missing_required(ok) == [], b.missing_required(ok))
check("filled brief: core loop is 2 to 4 steps", b.core_loop_ok(ok), ok["Core loop"])
check("filled brief: the three recommended one-liners are read", all(ok[k] for k in b.RECOMMENDED))
check("filled brief: 6 MVP items needs no push-back", b.mvp_pushback(ok, []) is None)
bad = b.parse_brief(fx("brief_missing.md"))
check("incomplete brief: missing required fields are listed", set(b.missing_required(bad)) == {"Player goal & fail state", "Out of scope", "Build order"}, b.missing_required(bad))
check("incomplete brief: a 1-step core loop is flagged", not b.core_loop_ok(bad))

long_ = b.parse_brief(fx("brief_mvp_too_long.md"))
cuttable = [l.strip() for l in fx("cuttable.txt").splitlines() if l.strip() and not l.startswith("#")]
pb = b.mvp_pushback(long_, cuttable)
check("more than 7 MVP items: push back", pb is not None and "too long for an MVP" in pb["message"], pb)
check("push-back keeps the MVP to 7 or fewer", pb and len(pb["mvp"]) <= 7, pb and len(pb["mvp"]))
check("the cut items go to Out of scope", pb and all(c in pb["out_of_scope"] for c in ["Moth costume shop", "Photo mode"]), pb)

check("write only on the explicit yes", b.may_write("Yes — write it"))
check("'go on' or agreeing to a cut is not a yes to the write", not b.may_write("go on") and not b.may_write("ok, cut them"))

check("next steps: /setup-engine only when engine.name is empty", b.next_steps({}) == ["/setup-engine", "/create-stories", "/dev-story"])
check("next steps: engine set -> /create-stories then /dev-story", b.next_steps({"engine": {"name": "godot"}}) == ["/create-stories", "/dev-story"])

with tempfile.TemporaryDirectory() as root:
    path = b.write_brief(root, fx("brief_ok.md"), p)
    check("the write creates design/ as needed", os.path.isfile(os.path.join(root, "design", "game-brief.md")), path)
end = b.finish(ok, True)
check("ends with the exact verdict line", end[-1] == "Verdict: COMPLETE — game brief written; next stop is code.", end)
check("summary line has the pitch, the MVP count and the path", "6 MVP items" in end[0] and "design/game-brief.md" in end[0], end[0])
check("stopped before the write: says it was not written", "not written" in b.finish(ok, False)[0])

print(f"RESULT {passed}/{total}")
sys.exit(0 if passed == total else 1)
