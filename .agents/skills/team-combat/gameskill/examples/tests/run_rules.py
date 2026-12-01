import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import team_combat as tc

FIX = os.path.join(EXAMPLES, "fixtures")


def load(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return json.load(f)


passed = 0
total = 0


def check(name, fn):
    global passed, total
    total += 1
    try:
        fn()
        passed += 1
        print(f"PASS {name}")
    except AssertionError as e:
        print(f"FAIL {name}: {e}")


def test_argument_check_empty():
    r = tc.argument_check("")
    assert r["stop"] is True, "empty feature must stop"
    assert "Usage:" in r["message"], "must print usage"


def test_argument_check_valid():
    r = tc.argument_check("melee parry")
    assert r["stop"] is False, "valid feature must not stop"


def test_phase_order():
    assert tc.phase_order() == [1, 2, 3, 5, 6], tc.phase_order()


def test_phase_gates():
    assert tc.is_phase_gate(1) is True
    assert tc.is_phase_gate(2) is True
    assert tc.is_phase_gate(3) is False
    assert tc.is_phase_gate(5) is False


def test_active_set_individual():
    spawned, not_spawned = tc.active_set("individual", ai_involved=False)
    assert spawned == ["gameplay-programmer"], spawned
    assert "game-designer" in not_spawned


def test_active_set_individual_ai():
    spawned, _ = tc.active_set("individual", ai_involved=True)
    assert "ai-programmer" in spawned, spawned


def test_active_set_small():
    spawned, not_spawned = tc.active_set("small")
    assert set(spawned) == set(tc.CORE_AGENTS), spawned
    assert tc.ENGINE_SPECIALIST in not_spawned


def test_active_set_studio():
    spawned, not_spawned = tc.active_set("studio")
    assert tc.ENGINE_SPECIALIST in spawned
    assert not_spawned == [], not_spawned


def test_announce_mentions_not_spawned():
    line = tc.announce_active_set("individual")
    assert "Active set" in line and "Not spawned" in line, line


def test_routing_nearest_core():
    spawned, _ = tc.active_set("individual")
    route = tc.nearest_core_agent("sound-designer", spawned)
    assert route == "gameplay-programmer", route


def test_gate_collaborative_prompts():
    assert tc.gate_outcome("collaborative", False) == "prompt"


def test_gate_guided_auto():
    assert tc.gate_outcome("guided", False) == "auto_advance"


def test_gate_autonomous_logs():
    assert tc.gate_outcome("autonomous", False) == "log_decision"


def test_gate_blocked_stops_all_modes():
    for mode in tc.AUTOMATION_MODES:
        assert tc.gate_outcome(mode, True) == "blocked", mode


def test_gate_always_ask_overrides_mode():
    for mode in tc.AUTOMATION_MODES:
        assert tc.gate_outcome(mode, False, "destructive") == "prompt", mode


def test_required_sections_standard_formulas():
    secs = tc.required_sections("standard", has_numeric_rules=True)
    assert "Formulas" in secs, secs


def test_required_sections_standard_no_formulas():
    secs = tc.required_sections("standard", has_numeric_rules=False)
    assert "Formulas" not in secs, secs


def test_valid_small_fixture():
    f = load("valid_small.json")
    missing = tc.validate_design_doc(f["design_doc"], f["workflow"],
                                     f["has_numeric_rules"])
    assert missing == [], missing


def test_bad_missing_section_rejected():
    f = load("bad_missing_section.json")
    missing = tc.validate_design_doc(f["design_doc"], f["workflow"],
                                     f["has_numeric_rules"])
    assert "Acceptance Criteria" in missing, missing


def test_bad_blocked_phase_rejected():
    f = load("bad_blocked_phase.json")
    report = tc.build_report(f["team_size"], f["ai_involved"],
                             f["engine_name"], f["automation"],
                             f["phase_results"])
    assert report["blocked_items"] == [2], report["blocked_items"]


def test_engine_validation_not_assessed():
    line = tc.engine_validation_line("")
    assert "NOT ASSESSED" in line, line


def test_report_structure_and_studio_adversarial():
    f = load("valid_studio.json")
    report = tc.build_report(f["team_size"], f["ai_involved"],
                             f["engine_name"], f["automation"],
                             f["phase_results"])
    assert tc.validate_report(report) == [], tc.validate_report(report)
    assert report["adversarial_pass_ran"] is True


check("argument_check_empty_stops", test_argument_check_empty)
check("argument_check_valid_proceeds", test_argument_check_valid)
check("phase_order_1_2_3_5_6", test_phase_order)
check("phase_gates_1_2_only", test_phase_gates)
check("active_set_individual", test_active_set_individual)
check("active_set_individual_ai", test_active_set_individual_ai)
check("active_set_small", test_active_set_small)
check("active_set_studio", test_active_set_studio)
check("announce_not_spawned", test_announce_mentions_not_spawned)
check("routing_nearest_core", test_routing_nearest_core)
check("gate_collaborative_prompts", test_gate_collaborative_prompts)
check("gate_guided_auto", test_gate_guided_auto)
check("gate_autonomous_logs", test_gate_autonomous_logs)
check("gate_blocked_stops_all", test_gate_blocked_stops_all_modes)
check("gate_always_ask_overrides", test_gate_always_ask_overrides_mode)
check("sections_standard_formulas", test_required_sections_standard_formulas)
check("sections_standard_no_formulas", test_required_sections_standard_no_formulas)
check("valid_small_fixture", test_valid_small_fixture)
check("bad_missing_section_rejected", test_bad_missing_section_rejected)
check("bad_blocked_phase_rejected", test_bad_blocked_phase_rejected)
check("engine_validation_not_assessed", test_engine_validation_not_assessed)
check("report_structure_studio", test_report_structure_and_studio_adversarial)

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
