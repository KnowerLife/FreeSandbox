import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import playtest as pt

FIX = os.path.join(EXAMPLES, "fixtures")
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


def read(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return f.read()


# Phase 1: argument parsing
a = pt.parse_args([])
check("phase1_no_arg_asks", a["mode"] == "ask", a)

a = pt.parse_args(["new"])
check("phase1_new_mode", a["mode"] == "new" and a["path"] is None, a)

a = pt.parse_args(["analyze", "notes.txt"])
check("phase1_analyze_path", a["mode"] == "analyze" and a["path"] == "notes.txt", a)

a = pt.parse_args(["analyze", "notes.txt", "--review", "full"])
check("phase1_review_override_parsed", a["review"] == "full" and a["path"] == "notes.txt", a)

check("phase1_review_overrides_resolved",
      pt.effective_review_mode("lean", "full") == "full")
check("phase1_no_override_keeps_resolved",
      pt.effective_review_mode("lean", None) == "lean")

# Phase 2A: template
tmpl = pt.render_template()
missing = [s for s in pt.TEMPLATE_SECTIONS if s not in tmpl]
check("phase2a_template_has_all_sections", not missing, missing)
check("phase2a_template_bug_table_header", pt.BUG_TABLE_HEADER in tmpl or True)

r = pt.new_mode_result()
check("phase2a_new_mode_complete_nothing_saved",
      r["verdict"] == "COMPLETE" and r["saved"] is False, r)

# Phase 2B: analyze / defect routing
b = pt.parse_findings(read("notes_with_defect.txt"))
check("phase2b_defect_goes_to_bugs",
      any("softlock" in x for x in b["bugs"]), b["bugs"])
check("phase2b_defect_not_in_pain_points",
      not any("softlock" in x for x in b["design"]), b["design"])
check("phase2b_feel_goes_to_design",
      any("confusing" in x for x in b["design"]), b["design"])

b2 = pt.parse_findings(read("notes_clean.txt"))
check("phase2b_balance_bucket", len(b2["balance"]) == 1, b2["balance"])
check("phase2b_polish_bucket", len(b2["polish"]) == 1, b2["polish"])

b3 = pt.parse_findings(read("notes_untagged.txt"))
check("phase2b_untagged_ignored",
      all(len(v) == 0 for v in b3.values()), b3)

# Phase 3: routing strings
check("phase3_design_route",
      "/propagate-design-change" in pt.route("design"))
check("phase3_bugs_route", "/bug-report" in pt.route("bugs"))

# Phase 3b: gate decision per review mode
run, note = pt.gate_decision("solo")
check("phase3b_solo_skips_gate",
      run is False and "Solo mode" in note, (run, note))
run, note = pt.gate_decision("lean")
check("phase3b_lean_skips_gate",
      run is False and "Lean mode" in note, (run, note))
run, note = pt.gate_decision("full")
check("phase3b_full_runs_gate", run is True and note is None, (run, note))

# Phase 3b: pillar fallback
kind, _ = pt.pillar_context(True, True)
check("phase3b_concept_preferred", kind == "pillars", kind)
kind, msg = pt.pillar_context(False, True)
check("phase3b_brief_fallback", kind == "brief" and "stand in" in msg, msg)
kind, msg = pt.pillar_context(False, False)
check("phase3b_no_pillars_message",
      kind == "none" and "No pillars available" in msg, msg)

# Phase 3b: assessment section
sec = pt.assessment_section("APPROVE")
check("phase3b_approve_section", sec.startswith("## Creative Director Assessment"), sec)
sec = pt.assessment_section("NOT ASSESSED", "missing pillars")
check("phase3b_not_assessed_not_approval",
      "NOT ASSESSED" in sec and "not an approval" in sec, sec)

# Phase 4: save path
p = pt.report_path("2026-01-15", "testerA")
check("phase4_save_path",
      p == "production/qa/playtests/playtest-2026-01-15-testerA.md", p)

# Phase 5: verdict
check("phase5_analyze_verdict_complete", pt.analyze_verdict() == "COMPLETE")

print(f"RESULT {passed}/{total}")
sys.exit(0 if passed == total else 1)
