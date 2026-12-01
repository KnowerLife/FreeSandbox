import os
import sys
import json

HERE = os.path.dirname(__file__)
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import pipeline  # noqa: E402

FIX = os.path.join(EXAMPLES, "fixtures")


def load(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return json.load(f)


passed = 0
total = 0


def check(name, cond, detail=""):
    global passed, total
    total += 1
    if cond:
        passed += 1
        print(f"PASS {name}")
    else:
        print(f"FAIL {name}: {detail}")


# 1. workspace layout
missing = pipeline.missing_workspace_files("lantern-moth", set())
check("workspace_required_files", len(missing) == len(pipeline.WORKSPACE_FILES),
      f"expected all missing, got {missing}")

# 2. workspace path
check("workspace_path", pipeline.workspace_path("lantern-moth") ==
      os.path.join("game-adaptations", "lantern-moth"), "path mismatch")

# 3. good brief validates
good = load("good_brief.json")
check("brief_good_valid", pipeline.validate_brief(good) == [],
      str(pipeline.validate_brief(good)))

# 4. missing dimension rejected
bad = load("bad_brief_missing_dim.json")
errs = pipeline.validate_brief(bad)
check("brief_missing_dimension", any("audience" in e for e in errs), str(errs))

# 5. blocking item gates deconstruction
blk = load("bad_brief_blocking.json")
check("brief_blocking_blocks", not pipeline.can_enter_deconstruction(blk),
      "blocking item should block")
check("brief_good_no_block", pipeline.can_enter_deconstruction(good),
      "good brief should pass")

# 6. experienceProfile enum
check("brief_profile_enum", pipeline.validate_brief(
    {**good, "experienceProfile": "fun-led"}) != [], "bad profile accepted")

# 7. targetFinish enum
check("brief_targetfinish_enum", pipeline.validate_brief(
    {**good, "targetFinish": "aaa"}) != [], "bad targetFinish accepted")

# 8. empty dimension must be N/A
check("brief_empty_needs_na", pipeline.validate_brief(
    {**good, "release_positioning": ""}) != [], "empty accepted")

# 9. machine states
check("state_vocab", pipeline.validate_state("PASS") and
      pipeline.validate_state("NOT_RUN") and pipeline.validate_state("FAIL")
      and not pipeline.validate_state("OK"), "state vocab wrong")

# 10. scope gate pass
docs = {"CONCEPT.md", "GAME_DESIGN.md", "ART_DIRECTION.md"}
res, errs = pipeline.gate_scope(good, {"ok": True}, docs, "web", "browser")
check("scope_gate_pass", res == "PASS", str(errs))

# 11. scope gate fails on missing handoff
res, errs = pipeline.gate_scope(good, {"ok": True}, {"CONCEPT.md"}, "web", "browser")
check("scope_gate_missing_handoff", res == "FAIL", str(errs))

# 12. scope gate fails on missing runtime
res, errs = pipeline.gate_scope(good, {"ok": True}, docs, "", "browser")
check("scope_gate_runtime", res == "FAIL", str(errs))

# 13. playable gate pass
vg = load("verification_good.json")
res, errs = pipeline.gate_playable(vg)
check("playable_gate_pass", res == "PASS", str(errs))

# 14. playable gate fails on NOT_RUN
vn = load("verification_bad_notrun.json")
res, errs = pipeline.gate_playable(vn)
check("playable_gate_notrun", res == "FAIL", str(errs))

# 15. playable gate fails on bad state
vb = load("verification_bad_badstate.json")
res, errs = pipeline.gate_playable(vb)
check("playable_gate_badstate", res == "FAIL", str(errs))

# 16. overall verdict NOT_RUN when a gate never ran
check("verdict_notrun", pipeline.overall_verdict("PASS", "NOT_RUN") == "NOT_RUN",
      "should be NOT_RUN")

# 17. overall verdict FAIL
check("verdict_fail", pipeline.overall_verdict("PASS", "FAIL") == "FAIL",
      "should be FAIL")

# 18. overall verdict PASS
check("verdict_pass", pipeline.overall_verdict("PASS", "PASS") == "PASS",
      "should be PASS")

# 19. finding routing
check("route_finding", pipeline.route_finding("design") == "GAME_DESIGN.md"
      and pipeline.route_finding("build") == "build/app"
      and pipeline.route_finding("nope") is None, "routing wrong")

# 20. budget review triggers
check("budget_review", pipeline.budget_review_due(0, 10, True) and
      pipeline.budget_review_due(5, 10, False) and
      not pipeline.budget_review_due(4, 10, False), "review trigger wrong")

# 21. budget exhaustion cannot yield PASS
check("budget_exhausted_no_pass",
      pipeline.resolve_budget_outcome(True, "PASS") == "NOT_RUN",
      "exhausted budget must not PASS")

# 22. resume picks earliest incomplete stage
check("resume_stage", pipeline.resume_stage({"completed": ["brief", "bible"]})
      == "concept", "resume stage wrong")

# 23. mode default + director stops
check("mode_default", pipeline.select_mode("weird") == "quick", "default wrong")
check("director_stops", pipeline.director_stop_points("director", False) ==
      ["concept", "post_whitebox", "visual_target"], "stops wrong")

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
