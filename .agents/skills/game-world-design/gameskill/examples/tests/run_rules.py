import json
import os
import sys

HERE = os.path.dirname(__file__)
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import world_design as wd

FIX = os.path.join(EXAMPLES, "fixtures")


def read(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return f.read()


def load_json(name):
    return json.loads(read(name))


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
bad_narr = read("bad_narrative_incomplete.md")
bad_no_profile = read("bad_section1_no_profile.md")
bad_slice = read("bad_slice_missing_field.md")

# --- input gate ---
check("inputs_required", wd.check_inputs({"SOURCE_BIBLE.md", "CONCEPT.md"}) == ["PRODUCT_BRIEF.md"],
      "missing PRODUCT_BRIEF not reported")
check("inputs_all_present", wd.check_inputs(set(wd.REQUIRED_INPUTS)) == [], "false missing")

# --- structure ---
check("structure_good", wd.validate_structure(good) == [], wd.validate_structure(good))
check("structure_missing_section5", any("section 5" in p for p in wd.validate_structure(bad_missing)),
      "missing section 5 not caught")

# --- section 1 fields ---
check("section1_good", wd.validate_section1(good) == [], wd.validate_section1(good))
check("section1_requires_experienceProfile",
      any("experienceProfile" in p for p in wd.validate_section1(bad_no_profile)),
      "experienceProfile not required")

# --- narrative N/A rule ---
check("narrative_na_ok", wd.validate_narrative(good) == [], wd.validate_narrative(good))
check("narrative_incomplete_rejected", wd.validate_narrative(bad_narr) != [],
      "incomplete narrative accepted")

# --- slice contract ---
check("slice_good", wd.validate_slice(good) == [], wd.validate_slice(good))
check("slice_missing_field", wd.validate_slice(bad_slice) != [], "slice field gap accepted")

# --- genre shell routing ---
check("shell_hybrid_needs_table", wd.needs_genre_shell("hybrid") is True, "hybrid should need shell")
check("shell_narrative_skips", wd.needs_genre_shell("narrative-led") is False, "narrative-led should skip")
check("shell_table_verdicts",
      wd.validate_genre_shell("hybrid", {"移动": "实现", "目标指引": "降级"}) == [],
      "valid shell table rejected")
check("shell_bad_verdict",
      wd.validate_genre_shell("hybrid", {"移动": "随便"}) != [],
      "bad shell verdict accepted")

# --- signature command ---
check("signature_groups_required",
      wd.validate_signature_command({"id": "x", "label": "y"}) != [],
      "missing signature groups accepted")
check("signature_absent_ok", wd.validate_signature_command(None) == [], "None should be ok")

# --- numeric rules ---
good_num = load_json("good_numeric.json")["records"]
bad_num = load_json("bad_numeric.json")["records"]
check("numeric_good", wd.check_numeric_consistency(good_num) == [], wd.check_numeric_consistency(good_num))
check("numeric_missing_feedback",
      any("可感知反馈" in p for p in wd.check_numeric_consistency(bad_num)),
      "missing feedback not caught")
check("numeric_readpoint_undeclared",
      any("not declared" in p for p in wd.check_numeric_consistency(bad_num)),
      "undeclared read point not caught")

# --- drift verdict ---
check("drift_requires_verdict",
      wd.drift_verdict(100, 90, "silent_sync") != [],
      "silent sync accepted")
check("drift_adopt_ok", wd.drift_verdict(100, 90, "adopt_impl") == [], "valid verdict rejected")

# --- routing / fallback ---
check("route_narrative_no_shell", wd.route_output("narrative-led")["genre_shell"] is False,
      "narrative route wrong")
check("fallback_language_follows_conversation", wd.fallback_language(None) is None,
      "fallback should be None")

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
