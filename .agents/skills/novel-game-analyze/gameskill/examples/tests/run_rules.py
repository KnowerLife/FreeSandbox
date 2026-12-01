import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import analyze  # noqa: E402

FIX = os.path.join(EXAMPLES, "fixtures")


def read(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return f.read()


def load_units():
    with open(os.path.join(FIX, "units.json"), encoding="utf-8") as f:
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


good = read("good_lantern_moth.md")
bad_missing = read("bad_missing_section.md")
bad_boundary = read("bad_bad_boundary.md")
bad_down = read("bad_downstream.md")
units = load_units()

# 1. required sections present in good fixture
check("required_sections_present",
      analyze.missing_sections(good) == [],
      analyze.missing_sections(good))

# 2. missing section rejected
check("missing_section_rejected",
      "空间与角色能动性" in analyze.missing_sections(bad_missing),
      analyze.missing_sections(bad_missing))

# 3. boundary table header exact
check("boundary_header_exact",
      analyze.check_boundary_table(good) == [],
      analyze.check_boundary_table(good))

# 4. bad boundary label rejected
check("boundary_label_only_four",
      any("bad boundary_type" in e for e in analyze.check_boundary_table(bad_boundary)),
      analyze.check_boundary_table(bad_boundary))

# 5. fact table header exact
check("fact_table_header_exact",
      analyze.check_fact_table(good) == [],
      analyze.check_fact_table(good))

# 6. roster required when 名分/座次 present
check("roster_required_for_rank",
      analyze.check_roster(good, needs_roster=True) == [],
      analyze.check_roster(good, needs_roster=True))

# 7. roster missing rejected
check("roster_missing_rejected",
      analyze.check_roster(bad_missing, needs_roster=True) != [],
      analyze.check_roster(bad_missing, needs_roster=True))

# 8. coverage table header states counts
check("coverage_header_counts",
      analyze.check_coverage_table(good) == [],
      analyze.check_coverage_table(good))

# 9. coverage success > total rejected
bad_cov = good.replace("| 开篇 1-4 | 4 | 4 |", "| 开篇 1-4 | 4 | 5 |")
check("coverage_success_le_total",
      analyze.check_coverage_table(bad_cov) != [],
      analyze.check_coverage_table(bad_cov))

# 10. downstream invention rejected
check("downstream_invention_rejected",
      analyze.check_no_downstream(bad_down) != [],
      analyze.check_no_downstream(bad_down))

# 11. good bible passes full validation
check("good_bible_passes",
      analyze.validate_bible(good, needs_roster=True) == [],
      analyze.validate_bible(good, needs_roster=True))

# 12. coverage gate passes on full units
check("coverage_gate_full_pass",
      analyze.coverage_gate(units["full"])[0] is True,
      analyze.coverage_gate(units["full"]))

# 13. coverage gate blocks partial units
check("coverage_gate_partial_block",
      analyze.coverage_gate(units["partial"])[0] is False,
      analyze.coverage_gate(units["partial"]))

# 14. concept gate blocks when not full and not scope-limited
check("concept_gate_blocks_partial",
      analyze.concept_gate(units["partial"], scope_limited=False)[0] is False,
      analyze.concept_gate(units["partial"], scope_limited=False))

# 15. concept gate allows explicit scope limit
check("concept_gate_scope_limited_ok",
      analyze.concept_gate(units["partial"], scope_limited=True)[0] is True,
      analyze.concept_gate(units["partial"], scope_limited=True))

# 16. design gap phrase for missing system
check("design_gap_phrase",
      analyze.design_gap_note(True, False) == analyze.DESIGN_GAP_PHRASE,
      analyze.design_gap_note(True, False))

# 17. inference must be tagged
facts = [{"id": "f1", "is_inference": True, "tagged": False}]
check("inference_must_be_tagged",
      analyze.check_inference_tagged(facts) == ["f1"],
      analyze.check_inference_tagged(facts))

# 18. character assertion not world fact
check("assertion_not_world_fact",
      analyze.check_character_assertion_not_world(
          {"is_character_assertion": True, "treated_as_world_fact": True}) is False,
      "treated as world fact")

# 19. conflict must be marked conflicted
check("conflict_marked_conflicted",
      analyze.check_conflict_kept(
          [{"id": "c1", "conflict": True, "boundary_type": "immutable"}]) == ["c1"],
      "conflict not marked")

# 20. evidence required for numeric/ability facts
check("evidence_required",
      analyze.check_evidence_present(
          [{"id": "e1", "needs_evidence": True, "evidence": ""}]) == ["e1"],
      "missing evidence")

# 21. one-off climax not a core loop
check("one_off_not_core_loop",
      analyze.check_playable_verb_repeatable(
          [{"id": "v1", "repeatable": False}]) == ["v1"],
      "non-repeatable verb")

# 22. identity action needs resistance
check("identity_action_resistance",
      analyze.check_identity_action_resistance(
          [{"id": "a1", "resistance": ""}]) == ["a1"],
      "missing resistance")

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
