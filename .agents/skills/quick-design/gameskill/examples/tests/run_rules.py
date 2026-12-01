import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import quick_design as qd  # noqa: E402

FIXTURES = os.path.join(EXAMPLES, "fixtures")

passed = 0
total = 0


def check(name, fn):
    global passed, total
    total += 1
    try:
        fn()
    except AssertionError as exc:
        print(f"FAIL {name}: {exc}")
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL {name}: {type(exc).__name__}: {exc}")
    else:
        passed += 1
        print(f"PASS {name}")


def load(name):
    with open(os.path.join(FIXTURES, name + ".json"), encoding="utf-8") as fh:
        return json.load(fh)


# --- classification (skill section 1) --------------------------------------
def test_classify_tuning():
    fx = load("tuning_jump_height")
    assert qd.classify(fx["change"]) == qd.TUNING


def test_classify_addition():
    fx = load("addition_parry_window")
    assert qd.classify(fx["change"]) == qd.ADDITION


def test_classify_new_small_system():
    fx = load("new_small_system_daynight")
    assert qd.classify(fx["change"]) == qd.NEW_SMALL_SYSTEM


def test_tuning_with_behavioral_change_rejected():
    assert qd.classify({"kind": "Tuning", "behavioral_change": True}) is None


def test_addition_needs_1_or_2_states():
    assert qd.classify({"kind": "Addition", "new_states": 0}) is None
    assert qd.classify({"kind": "Addition", "new_states": 3}) is None


# --- escalation gate (skill section 1/5) -----------------------------------
def test_redirect_cross_system():
    fx = load("redirect_cross_system")
    verdict, reasons = qd.verdict(fx["change"])
    assert verdict == qd.VERDICT_REDIRECTED, verdict
    assert any("cross-system" in r for r in reasons), reasons


def test_redirect_over_one_week():
    fx = load("redirect_over_week")
    verdict, reasons = qd.verdict(fx["change"])
    assert verdict == qd.VERDICT_REDIRECTED, verdict
    assert any("one week" in r for r in reasons), reasons


def test_within_week_ceiling():
    assert qd.within_week(qd.MAX_IMPLEMENTATION_HOURS)
    assert not qd.within_week(qd.MAX_IMPLEMENTATION_HOURS + 1)


def test_small_system_within_week_complete():
    fx = load("new_small_system_daynight")
    verdict, reasons = qd.verdict(fx["change"])
    assert verdict == qd.VERDICT_COMPLETE, (verdict, reasons)


# --- required structure (skill section 3) ----------------------------------
def test_tuning_spec_valid():
    fx = load("tuning_jump_height")
    problems = qd.validate_spec(fx["spec"], qd.TUNING)
    assert problems == [], problems


def test_addition_spec_valid():
    fx = load("addition_parry_window")
    problems = qd.validate_spec(fx["spec"], qd.ADDITION)
    assert problems == [], problems


def test_new_small_system_spec_valid():
    fx = load("new_small_system_daynight")
    problems = qd.validate_spec(fx["spec"], qd.NEW_SMALL_SYSTEM)
    assert problems == [], problems


def test_missing_section_rejected():
    fx = load("tuning_jump_height")
    broken = fx["spec"].replace("## Tuning Knob Mapping", "## Knob Notes")
    problems = qd.validate_spec(broken, qd.TUNING)
    assert any("Tuning Knob Mapping" in p for p in problems), problems


def test_missing_motivation_section_rejected():
    fx = load("addition_parry_window")
    broken = fx["spec"].replace("## Motivation", "## Why")
    problems = qd.validate_spec(broken, qd.ADDITION)
    assert any("Motivation" in p for p in problems), problems


def test_new_small_system_needs_json_data():
    fx = load("new_small_system_daynight")
    broken = fx["spec"].replace("assets/data/day-cycle.json", "hardcoded")
    problems = qd.validate_spec(broken, qd.NEW_SMALL_SYSTEM)
    assert any("assets/data" in p for p in problems), problems


# --- knob rules (skill section 3) ------------------------------------------
def test_knob_rows_valid():
    fx = load("new_small_system_daynight")
    assert qd.validate_knob_rows(fx["knob_rows"]) == []


def test_knob_bad_category_rejected():
    rows = [{"knob": "x", "default": 1, "min": 0, "max": 2, "category": "mood"}]
    problems = qd.validate_knob_rows(rows)
    assert any("bad category" in p for p in problems), problems


def test_knob_default_outside_range_rejected():
    rows = [{"knob": "x", "default": 9, "min": 0, "max": 2, "category": "feel"}]
    problems = qd.validate_knob_rows(rows)
    assert any("outside range" in p for p in problems), problems


# --- tuning mapping range (skill section 3) --------------------------------
def test_tuning_mapping_within_range():
    fx = load("tuning_jump_height")
    assert qd.validate_tuning_mapping(fx["mapping"]) == []
    assert qd.knob_range_status(6, 3, 8) == "within"


def test_tuning_mapping_outside_needs_explanation():
    fx = load("tuning_out_of_range")
    problems = qd.validate_tuning_mapping(fx["mapping"])
    assert any("outside" in p for p in problems), problems


# --- output path / filename (skill section 4) ------------------------------
def test_spec_path_kebab_and_date():
    path = qd.spec_path("Moth Hop Height Tuning", "2026-03-10")
    assert path == "design/quick-specs/moth-hop-height-tuning-2026-03-10.md", path


# --- context scan fallbacks (skill section 2) ------------------------------
def test_context_fallbacks_no_gdd_no_index():
    lines = qd.context_report(None, [], False)
    joined = "\n".join(lines)
    assert "No GDD for" in joined, joined
    assert "No systems index found" in joined, joined
    assert "none" in joined, joined


def test_context_names_prior_spec():
    lines = qd.context_report(
        "design/gdd/lantern-moth.md",
        [{"path": "design/quick-specs/glow-2026-01-01.md", "agrees": True}],
        True,
    )
    joined = "\n".join(lines)
    assert "glow-2026-01-01.md agrees" in joined, joined


# --- fixture-level end-to-end verdicts -------------------------------------
def test_fixtures_expect_valid_match():
    for name in (
        "tuning_jump_height",
        "addition_parry_window",
        "new_small_system_daynight",
        "redirect_cross_system",
        "redirect_over_week",
    ):
        fx = load(name)
        verdict, _ = qd.verdict(fx["change"])
        ok = verdict == qd.VERDICT_COMPLETE
        assert ok == fx["expect_valid"], f"{name}: verdict {verdict}"


for _name, _fn in list(globals().items()):
    if _name.startswith("test_") and callable(_fn):
        check(_name, _fn)

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
