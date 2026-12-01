import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import team_level as tl  # noqa: E402

FIX = os.path.join(EXAMPLES, "fixtures")
passed = 0
total = 0


def read(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return f.read()


def check(name, cond, detail=""):
    global passed, total
    total += 1
    if cond:
        passed += 1
        print(f"PASS {name}")
    else:
        print(f"FAIL {name}: {detail}")


# 1. team.size default is individual (level-designer only).
check("size_default_individual",
      tl.active_set(tl.DEFAULT_SIZE) == ["level-designer"],
      tl.active_set(tl.DEFAULT_SIZE))

# 2. small adds systems-designer, art-director, qa-tester.
check("size_small_adds_three",
      set(tl.active_set("small")) ==
      {"level-designer", "systems-designer", "art-director", "qa-tester"},
      tl.active_set("small"))

# 3. studio is the full pipeline.
check("size_studio_full",
      set(tl.active_set("studio")) == set(tl.PIPELINE_AGENTS),
      tl.active_set("studio"))

# 4. Active-set announcement lists not-spawned agents.
ann = tl.announcement("individual")
check("announcement_lists_not_spawned",
      "narrative-director" in ann["not_spawned"] and
      "Active set" in ann["line"], ann["line"])

# 5. Phase order is 1..5.
check("phase_order_1_to_5",
      [p[0] for p in tl.PHASES] == [1, 2, 3, 4, 5],
      [p[0] for p in tl.PHASES])

# 6. Every phase is a gate.
check("every_phase_is_gate",
      all(tl.phase_is_gate(p[0]) for p in tl.PHASES), "gate missing")

# 7. collaborative gate awaits approval.
check("gate_collaborative_awaits",
      tl.gate_outcome(1, "collaborative") == "await-approval",
      tl.gate_outcome(1, "collaborative"))

# 8. guided gate auto-advances unless blocked.
check("gate_guided_auto",
      tl.gate_outcome(1, "guided") == "auto-advance" and
      tl.gate_outcome(1, "guided", blocked=True) == "blocked", "guided")

# 9. autonomous gate records via log_decision.
check("gate_autonomous_logs",
      tl.gate_outcome(1, "autonomous") == "log-decision",
      tl.gate_outcome(1, "autonomous"))

# 10. Non-core agent routes through nearest core at individual.
check("route_noncore_through_core",
      tl.nearest_core("narrative-director", "individual") == "level-designer",
      tl.nearest_core("narrative-director", "individual"))

# 11. Phase 1 at individual spawns nothing, routes all three.
r = tl.route_phase(1, "individual")
check("phase1_individual_routes_all",
      r["spawned"] == [] and len(r["routed"]) == 3, r)

# 12. Phase 2 at individual spawns level-designer.
r = tl.route_phase(2, "individual")
check("phase2_individual_spawns_ld",
      r["spawned"] == ["level-designer"], r)

# 13. --review overrides config review_mode.
cfg = tl.resolve_config(cli_review="lean", config={"review_mode": "full"})
check("review_cli_overrides", cfg["review_mode"] == "lean", cfg)

# 14. Missing config falls back to defaults.
cfg = tl.resolve_config()
check("config_defaults",
      cfg == {"review_mode": "solo", "automation": "collaborative",
              "team.size": "individual"}, cfg)

# 15. Art-director step 4 writes production-concepts.md.
check("art_step4_path",
      tl.artifact_path("art-director", "lantern-moth", step=4) ==
      "production/levels/lantern-moth/production-concepts.md",
      tl.artifact_path("art-director", "lantern-moth", step=4))

# 16. Slugify level name.
check("slugify", tl.slugify("Lantern Moth") == "lantern-moth",
      tl.slugify("Lantern Moth"))

# 17. Good narrative passes heading validation.
ok, why = tl.validate_artifact("narrative.md", read("good_studio_narrative.md"))
check("good_narrative_valid", ok, why)

# 18. Bad layout missing Landmarks heading is rejected.
ok, why = tl.validate_artifact("layout.md",
                               read("bad_layout_missing_heading.md"))
check("bad_layout_missing_heading", not ok and "Landmarks" in why[0], why)

# 19. Good layout passes.
ok, why = tl.validate_artifact("layout.md", read("good_layout.md"))
check("good_layout_valid", ok, why)

# 20. Unresolved adjacent area is surfaced.
missing = tl.check_adjacent_dependencies(
    read("bad_layout_unresolved_adjacent.md"), existing_levels={"tutorial-village"})
check("adjacent_unresolved_surfaced", missing == ["moon-grove"], missing)

# 21. Resolved adjacent areas produce no gap.
missing = tl.check_adjacent_dependencies(
    read("good_layout.md"),
    existing_levels={"tutorial-village", "moon-grove"})
check("adjacent_resolved_ok", missing == [], missing)

# 22. Empty argument yields usage guidance, no spawn.
plan = tl.run_plan("")
check("empty_arg_usage", plan["spawned"] is False and
      "Usage:" in plan["usage"], plan)

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
