"""Plain-python checks for the localize skill's deterministic rules.

Each check name cites the SKILL.md rule it exercises.
"""

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import localize  # noqa: E402

FIX = os.path.join(EXAMPLES, "fixtures")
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


def load_json(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return json.load(f)


# --- argument parsing ------------------------------------------------------

def t_no_subcommand_fails():
    sub, _ = localize.parse_args([])
    assert sub is None
    r = localize.usage_result()
    assert r["verdict"] == "FAIL", r
    assert r["reason"] == "missing required subcommand", r


def t_unknown_subcommand_fails():
    sub, _ = localize.parse_args(["translate"])
    assert sub is None, sub


def t_known_subcommand_parses():
    sub, rest = localize.parse_args(["vo-pipeline", "scan"])
    assert sub == "vo-pipeline", sub
    assert rest == ["scan"], rest


# --- read-only modes -------------------------------------------------------

def t_scan_is_read_only():
    assert localize.is_read_only("scan")
    assert localize.write_path("scan") is None


def t_validate_is_read_only():
    assert localize.is_read_only("validate")
    assert localize.write_path("validate") is None


def t_status_is_read_only():
    assert localize.is_read_only("status")
    assert localize.write_path("status") is None


# --- code root -------------------------------------------------------------

def t_unresolved_root_not_assessed():
    root, src = localize.resolve_code_root(None, [])
    assert root is None and src == "unresolved", (root, src)
    r = localize.scan_result(root)
    assert r["verdict"] == "NOT ASSESSED", r
    assert "code root unresolved" in r["reason"], r


def t_ambiguous_root_not_guessed():
    root, src = localize.resolve_code_root(None, ["src", "Assets"])
    assert root is None and src == "unresolved", (root, src)


def t_engine_name_picks_root():
    root, src = localize.resolve_code_root("Unity", ["src"])
    assert root == "Assets" and src == "engine.name", (root, src)


# --- scan findings ---------------------------------------------------------

def t_scan_reads_tags():
    lines = localize.load_lines(os.path.join(FIX, "scan_godot.txt"))
    f = localize.scan_findings(lines)
    cats = {x["category"] for x in f}
    assert cats == {"hardcoded", "placeholder", "ltr", "plural"}, cats
    assert len(f) == 5, len(f)


# --- validate --------------------------------------------------------------

def t_validate_placeholder_mismatch_blocking():
    src = load_json("strings_en.json")
    fr = load_json("strings_fr.json")
    issues = localize.validate_locale(src, fr, plural_required=2)
    kinds = {(i["key"], i["issue"]) for i in issues}
    assert ("dialogue.moth.greeting", "placeholder_mismatch") in kinds, kinds
    sev = {i["issue"]: i["severity"] for i in issues}
    assert sev["placeholder_mismatch"] == "BLOCKING", sev


def t_validate_orphan_and_stale():
    src = load_json("strings_en.json")
    fr = load_json("strings_fr.json")
    issues = localize.validate_locale(src, fr, plural_required=2)
    kinds = {(i["key"], i["issue"]) for i in issues}
    assert ("menu.old.quit", "orphan") in kinds, kinds


# --- status ----------------------------------------------------------------

def t_status_no_table_not_assessed():
    r = localize.status_report(None, {}, freeze_active=False)
    assert r["verdict"] == "NOT ASSESSED", r
    assert "no string table found" in r["reason"], r


def t_status_has_required_columns():
    src = load_json("strings_en.json")
    fr = load_json("strings_fr.json")
    r = localize.status_report(src, {"fr": fr}, freeze_active=True)
    assert r["heading"] == "## Localization Status", r["heading"]
    assert r["columns"] == localize.STATUS_COLUMNS, r["columns"]
    assert r["freeze"] == "Active", r["freeze"]
    row = r["rows"][0]
    assert row["total"] == 3 and row["translated"] == 3, row


# --- cultural review -------------------------------------------------------

def t_cultural_severities():
    lines = localize.load_lines(os.path.join(FIX, "cultural_review.txt"))
    f = localize.cultural_findings(lines)
    sevs = [x["severity"] for x in f]
    assert sevs.count("BLOCKING") == 2, sevs
    assert sevs.count("ADVISORY") == 1, sevs
    assert sevs.count("NOTE") == 1, sevs


# --- QA verdict ------------------------------------------------------------

def t_qa_fail_outranks_not_assessed():
    v = localize.qa_verdict(blocking_open=True, checks_not_run=["playthrough"],
                            conditions=["x"])
    assert v == "FAIL", v


def t_qa_not_assessed_outranks_pass():
    v = localize.qa_verdict(blocking_open=False, checks_not_run=["playthrough"],
                            conditions=[])
    assert v == "NOT ASSESSED", v


def t_qa_pass_with_conditions():
    v = localize.qa_verdict(blocking_open=False, checks_not_run=[],
                            conditions=["resolve LOC-002"])
    assert v == "PASS WITH CONDITIONS", v


# --- freeze ----------------------------------------------------------------

def t_freeze_active_reports_violations():
    status, violations = localize.freeze_status("ACTIVE", 3)
    assert status == "ACTIVE", status
    assert violations == 3, violations


# --- brief template --------------------------------------------------------

def t_brief_has_all_sections():
    text = open(os.path.join(FIX, "translator_brief.md"), encoding="utf-8").read()
    missing = localize.brief_missing_sections(text)
    assert missing == [], missing


# --- automation mode -------------------------------------------------------

def t_autonomous_always_ask_prompts():
    assert localize.should_ask("autonomous", "minor", "scope_changes") is True
    assert localize.should_ask("autonomous", "minor", None) is False


def t_guided_minor_proceeds():
    assert localize.should_ask("guided", "minor") is False
    assert localize.should_ask("guided", "major") is True


# --- write paths -----------------------------------------------------------

def t_write_paths_filled():
    p = localize.write_path("qa", locale="fr", date="2026-01-01")
    assert p == "production/localization/loc-qa-fr-2026-01-01.md", p
    assert localize.write_path("extract") == "assets/data/strings/strings-en.json"


CHECKS = [
    ("no-subcommand-FAIL", t_no_subcommand_fails),
    ("unknown-subcommand-FAIL", t_unknown_subcommand_fails),
    ("known-subcommand-parses", t_known_subcommand_parses),
    ("scan-read-only", t_scan_is_read_only),
    ("validate-read-only", t_validate_is_read_only),
    ("status-read-only", t_status_is_read_only),
    ("unresolved-root-NOT-ASSESSED", t_unresolved_root_not_assessed),
    ("ambiguous-root-not-guessed", t_ambiguous_root_not_guessed),
    ("engine-name-picks-root", t_engine_name_picks_root),
    ("scan-reads-tags", t_scan_reads_tags),
    ("validate-placeholder-BLOCKING", t_validate_placeholder_mismatch_blocking),
    ("validate-orphan", t_validate_orphan_and_stale),
    ("status-no-table-NOT-ASSESSED", t_status_no_table_not_assessed),
    ("status-columns", t_status_has_required_columns),
    ("cultural-severities", t_cultural_severities),
    ("qa-FAIL-outranks", t_qa_fail_outranks_not_assessed),
    ("qa-NOT-ASSESSED-outranks-pass", t_qa_not_assessed_outranks_pass),
    ("qa-PASS-WITH-CONDITIONS", t_qa_pass_with_conditions),
    ("freeze-violations", t_freeze_active_reports_violations),
    ("brief-all-sections", t_brief_has_all_sections),
    ("autonomous-always-ask", t_autonomous_always_ask_prompts),
    ("guided-minor-proceeds", t_guided_minor_proceeds),
    ("write-paths-filled", t_write_paths_filled),
]

for name, fn in CHECKS:
    check(name, fn)

# code-root-resolution.md: names compare exactly; Godot's lower-case assets/ is not Unity's Assets/
def _exact_names():
    r = localize.resolve_code_root(None, ["src", "assets"])
    assert r == ("src", "detected"), r


def _two_roots():
    r = localize.resolve_code_root(None, ["src", "Assets"])
    assert r == (None, "unresolved"), r


check("code-root-exact-names", _exact_names)
check("code-root-two-roots-unresolved", _two_roots)

print(f"RESULT {passed}/{total}")
sys.exit(0 if passed == total else 1)
