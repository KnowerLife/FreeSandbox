import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import level_design as ld  # noqa: E402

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


def load(name):
    return ld.load_fixture(ld.fixture_path(name))


good = load("good_lantern_moth.json")
bad_fallback = load("bad_no_fallback.json")
bad_art = load("bad_art_before_greybox.json")
bad_pacing = load("bad_pacing_drift.json")
bad_dead = load("bad_dead_end.json")

# --- Required structure -----------------------------------------------------
check("sections_required", ld.validate_sections(good) == [],
      ld.validate_sections(good))
check("sections_missing_detected",
      "missing section: pacing" in ld.validate_sections(
          {k: v for k, v in good.items() if k != "pacing"}),
      "pacing removal not caught")

# --- Encounter fields / combat critical rule --------------------------------
check("encounter_fields_required", ld.validate_encounter(good["encounters"][0]) == [],
      ld.validate_encounter(good["encounters"][0]))
check("combat_needs_fallback",
      any("fallback" in e for e in ld.validate_encounter(bad_fallback["encounters"][0])),
      ld.validate_encounter(bad_fallback["encounters"][0]))
check("combat_min_two_approaches",
      any("approaches" in e for e in ld.validate_encounter(
          {"id": "x", "kind": "combat", "entry_read_time_s": 2.0,
           "approaches": ["only_one"], "fallback": "f"})),
      "single approach accepted")
check("combat_min_read_time",
      any("read time" in e for e in ld.validate_encounter(
          {"id": "x", "kind": "combat", "entry_read_time_s": 0.2,
           "approaches": ["a", "b"], "fallback": "f"})),
      "short read time accepted")
check("non_combat_exempt",
      ld.validate_encounter(good["encounters"][1]) == [],
      ld.validate_encounter(good["encounters"][1]))

# --- Grey-box gate ----------------------------------------------------------
check("greybox_gate_blocks_art",
      any("greybox" in e for e in ld.check_greybox_gate(bad_art)),
      ld.check_greybox_gate(bad_art))
check("greybox_gate_allows_signed",
      ld.check_greybox_gate(good) == [],
      ld.check_greybox_gate(good))

# --- Pacing tolerance -------------------------------------------------------
check("pacing_within_20pct", ld.check_pacing(good) == [], ld.check_pacing(good))
check("pacing_drift_rejected",
      any("drift" in e for e in ld.check_pacing(bad_pacing)),
      ld.check_pacing(bad_pacing))
check("pacing_boundary_ok",
      ld.check_pacing({"playtest": {"pacing_chart_s": 100, "pacing_actual_s": 120}}) == [],
      "exactly 20% rejected")
check("pacing_missing_timing",
      any("missing" in e for e in ld.check_pacing({"playtest": {}})),
      "missing timing not caught")

# --- Observed approaches metric --------------------------------------------
check("observed_two_approaches",
      ld.check_observed_approaches(good) == [],
      ld.check_observed_approaches(good))
check("observed_one_rejected",
      any("observed" in e for e in ld.check_observed_approaches(
          {"encounters": [{"id": "e", "observed_approaches": ["a"]}]})),
      "single observed approach accepted")

# --- Critical path graph ----------------------------------------------------
check("critical_path_reachable", ld.check_critical_path(good) == [],
      ld.check_critical_path(good))
check("dead_end_unmarked_rejected",
      any("dead end" in e for e in ld.check_critical_path(bad_dead)),
      ld.check_critical_path(bad_dead))
check("unreachable_node_rejected",
      any("unreachable" in e for e in ld.check_critical_path(
          {"layout": {"graph": {"start": "a", "nodes": {
              "a": {"next": [], "dead_end": True},
              "b": {"next": [], "dead_end": True}}}}})),
      "unreachable node accepted")
check("edge_to_unknown_rejected",
      any("unknown" in e for e in ld.check_critical_path(
          {"layout": {"graph": {"start": "a", "nodes": {
              "a": {"next": ["ghost"], "dead_end": False}}}}})),
      "unknown edge accepted")

# --- Top-level verdict ------------------------------------------------------
check("good_plan_ok", ld.validate_plan(good)["ok"], ld.validate_plan(good)["errors"])
check("bad_fallback_plan_rejected", not ld.validate_plan(bad_fallback)["ok"],
      "bad fallback plan accepted")
check("bad_art_plan_rejected", not ld.validate_plan(bad_art)["ok"],
      "bad art plan accepted")
check("bad_pacing_plan_rejected", not ld.validate_plan(bad_pacing)["ok"],
      "bad pacing plan accepted")
check("bad_dead_end_plan_rejected", not ld.validate_plan(bad_dead)["ok"],
      "bad dead end plan accepted")

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
