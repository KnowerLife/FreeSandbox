import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import qa  # noqa: E402

FIX = os.path.join(EXAMPLES, "fixtures")

passed = 0
total = 0


def check(name, fn):
    global passed, total
    total += 1
    try:
        fn()
    except AssertionError as exc:
        print("FAIL %s: %s" % (name, exc))
    except Exception as exc:  # noqa: BLE001
        print("FAIL %s: %r" % (name, exc))
    else:
        passed += 1
        print("PASS %s" % name)


def load(name):
    with open(os.path.join(FIX, name), "r", encoding="utf-8") as fh:
        return json.load(fh)


def materialise(fixture):
    """Write fixture files into a temp workspace; return workspace path."""
    ws = tempfile.mkdtemp(prefix="lantern-")
    for rel, content in fixture.get("files", {}).items():
        full = os.path.join(ws, rel)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8") as fh:
            fh.write(content)
    return ws


def validate_fixture(fixture):
    ws = materialise(fixture)
    return qa.full_validate(fixture["verification"], fixture["evidence"], ws)


# --- schema / structure rules ---------------------------------------------

def t_schema_version():
    doc = load("good_pass.json")["verification"]
    assert doc["schemaVersion"] == qa.SCHEMA_VERSION


def t_top_level_exact():
    doc = load("good_pass.json")["verification"]
    assert set(doc.keys()) == set(qa.TOP_LEVEL_FIELDS)


def t_six_checks_exact():
    doc = load("good_pass.json")["verification"]
    assert set(doc["checks"].keys()) == set(qa.SIX_CHECKS)


def t_missing_check_rejected():
    errs = validate_fixture(load("bad_missing_check.json"))
    assert any("six keys" in e for e in errs), errs


def t_status_enum():
    doc = load("good_pass.json")["verification"]
    assert doc["status"] in qa.VALID_STATUS


# --- evidence rules -------------------------------------------------------

def t_evidence_schema_v1():
    ev = load("good_pass.json")["evidence"]
    assert ev["schemaVersion"] == qa.EVIDENCE_SCHEMA_VERSION


def t_evidence_runid_matches():
    fx = load("good_pass.json")
    assert fx["evidence"]["runId"] == fx["verification"]["completeRun"]["id"]


def t_evidence_no_copy_command():
    errs = validate_fixture(load("bad_evidence_copy.json"))
    assert any("must not copy" in e for e in errs), errs


def t_evidence_visual_exists():
    fx = load("good_pass.json")
    ws = materialise(fx)
    errs = qa.validate_evidence(fx["evidence"], "main-path", ws)
    assert not errs, errs


def t_evidence_visual_missing_rejected():
    fx = load("good_pass.json")
    fx["evidence"]["observations"]["render"]["visual"] = "qa/evidence/nope.png"
    errs = validate_fixture(fx)
    assert any("render.visual" in e for e in errs), errs


def t_evidence_outcome_consistency():
    fx = load("good_pass.json")
    fx["evidence"]["observations"]["outcome"]["state"] = "wrong"
    errs = validate_fixture(fx)
    assert any("outcome.state" in e for e in errs), errs


def t_evidence_restart_consistency():
    fx = load("good_pass.json")
    fx["evidence"]["observations"]["restart"]["state"] = "wrong"
    errs = validate_fixture(fx)
    assert any("restart.state" in e for e in errs), errs


def t_evidence_input_trace_nonempty():
    fx = load("good_pass.json")
    fx["evidence"]["inputTrace"] = []
    errs = validate_fixture(fx)
    assert any("inputTrace" in e for e in errs), errs


# --- verdict precedence ---------------------------------------------------

def t_good_pass_valid():
    errs = validate_fixture(load("good_pass.json"))
    assert not errs, errs


def t_soft_pass_rejected():
    # verify.exitCode != 0 must be FAIL, not PASS (安全失败仍是 FAIL)
    fx = load("bad_soft_pass.json")
    assert qa.compute_verdict(fx["verification"]) == "FAIL"
    errs = validate_fixture(fx)
    assert any("computed verdict" in e for e in errs), errs


def t_not_run_not_pass():
    # 未运行或失败的必需项不能满足整体 PASS
    fx = load("good_not_run.json")
    assert qa.compute_verdict(fx["verification"]) == "NOT_RUN"
    errs = validate_fixture(fx)
    assert not errs, errs


def t_no_pass_with_gaps():
    # 缺口写结构化 limitation，不发明 PASS_WITH_GAPS
    doc = load("good_not_run.json")["verification"]
    assert doc["status"] != "PASS_WITH_GAPS"
    assert doc["status"] in qa.VALID_STATUS


# --- path / runtime rules -------------------------------------------------

def t_evidence_path_relative():
    assert qa.is_workspace_relative("qa/evidence/run.json")
    assert not qa.is_workspace_relative("/tmp/run.json")
    assert not qa.is_workspace_relative("C:/Users/x/run.json")


def t_runtime_conflict_errors():
    # 与 brief 冲突时先报错，不由 QA 猜值
    try:
        qa.resolve_runtime({"targetRuntime": "switch"})
    except qa.QaError:
        return
    raise AssertionError("missing testedRuntime should raise")


def t_runtime_mismatch_limitation():
    lims = qa.runtime_limitations("switch", "linux")
    assert lims and lims[0]["scope"] == "target device"


def t_issue_category():
    assert qa.categorise_issue({"category": "design"}) == "design"
    try:
        qa.categorise_issue({"category": "fun"})
    except qa.QaError:
        return
    raise AssertionError("invalid category should raise")


for _name, _fn in list(globals().items()):
    if _name.startswith("t_") and callable(_fn):
        check(_name[2:], _fn)

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
