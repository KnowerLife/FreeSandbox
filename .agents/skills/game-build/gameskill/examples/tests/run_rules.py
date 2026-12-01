import os
import sys

HERE = os.path.dirname(__file__)
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import novel_build as nb

FIX = os.path.join(EXAMPLES, "fixtures")


def load(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return f.read()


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


# 1. required sections present in good whitebox
wb = load("whitebox_ok.md")
check("sections_required_whitebox", nb.missing_sections(wb) == [],
      nb.missing_sections(wb))

# 2. good whitebox validates clean
errs = nb.validate_brief(wb)
check("whitebox_validates", errs == [], errs)

# 3. good production validates clean
prod = load("production_ok.md")
errs = nb.validate_brief(prod)
check("production_validates", errs == [], errs)

# 4. missing section rejected
bad = load("bad_missing_section.md")
errs = nb.validate_brief(bad)
check("missing_section_rejected",
      any("missing section" in e for e in errs), errs)

# 5. production without ART_DIRECTION rejected
bad = load("bad_production_no_art.md")
errs = nb.validate_brief(bad, has_art_direction=False)
check("production_needs_art_direction",
      any("ART_DIRECTION" in e for e in errs), errs)

# 6. whitebox verify must be NOT_APPLICABLE
bad = load("bad_whitebox_verify.md")
errs = nb.validate_brief(bad)
check("whitebox_verify_not_applicable",
      any("NOT_APPLICABLE" in e for e in errs), errs)

# 7. stage/path enumeration
s = nb.parse_brief(wb)
check("stage_path_enum", nb.check_stage_path(s) == [], nb.check_stage_path(s))

# 8. bad stage value rejected
s2 = nb.parse_brief(wb.replace("buildStage: whitebox", "buildStage: demo"))
check("bad_stage_rejected", nb.check_stage_path(s2) != [], "demo accepted")

# 9. unknown toolchain value must be NOT_AVAILABLE
s3 = nb.parse_brief(wb.replace("engineVersion: NOT_AVAILABLE: no pinned build",
                               "engineVersion: latest"))
check("unknown_value_needs_not_available",
      nb.check_unknown_values(s3) != [], "latest accepted")

# 10. verification owner by stage
check("whitebox_owner_design", nb.check_verification_owner(s) == [],
      nb.check_verification_owner(s))
sp = nb.parse_brief(prod)
check("production_owner_game_qa", nb.check_verification_owner(sp) == [],
      nb.check_verification_owner(sp))

# 11. evidence must be workspace-relative
s4 = nb.parse_brief(wb.replace("evidence: build/evidence/whitebox_light.txt",
                               "evidence: /tmp/ev.txt"))
check("evidence_relative", nb.check_evidence_path(s4) != [], "absolute accepted")

# 12. start command required
s5 = nb.parse_brief(wb.replace("start: python main.py", "start: NONE"))
check("start_required", nb.check_commands(s5) != [], "NONE accepted")

# 13. alternative runtime needs limitation
s6 = nb.parse_brief(wb.replace("testedRuntime: python-3.13",
                               "testedRuntime: browser").replace(
                                   "# 限制\nnone", "# 限制\n"))
check("alt_runtime_needs_limitation",
      nb.check_limitations(s6) != [], "no limitation recorded")

# 14. completion evidence whitebox needs modelCheck
check("whitebox_completion_evidence", nb.completion_evidence(s) == [],
      nb.completion_evidence(s))

# 15. completion evidence production needs verify
check("production_completion_evidence", nb.completion_evidence(sp) == [],
      nb.completion_evidence(sp))

# 16. output paths by stage
check("output_paths_whitebox", nb.output_paths("whitebox") == ["build/BUILD_BRIEF.md"],
      nb.output_paths("whitebox"))
check("output_paths_production",
      nb.output_paths("production") == ["build/BUILD_BRIEF.md", "qa/verification.json"],
      nb.output_paths("production"))

# 17. verdict mapping
check("verdict_pass", nb.verdict([]) == "PASS", nb.verdict([]))
check("verdict_fail", nb.verdict(["x"]) == "FAIL", nb.verdict(["x"]))

# 18. missing GAME_DESIGN rejected
errs = nb.validate_brief(wb, has_game_design=False)
check("needs_game_design", any("GAME_DESIGN" in e for e in errs), errs)

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
