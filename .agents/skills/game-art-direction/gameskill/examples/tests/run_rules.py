import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import art_direction as ad  # noqa: E402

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


def load(fn):
    return ad.load_fixture(os.path.join(FIX, fn))


# 1. required inputs gate
check("inputs_required", ad.missing_inputs(["GAME_DESIGN.md"]) == ["PRODUCT_BRIEF.md"],
      "should report missing PRODUCT_BRIEF.md")
check("inputs_present_ok", ad.missing_inputs(["GAME_DESIGN.md", "PRODUCT_BRIEF.md"]) == [],
      "both present should pass")

# 2. fallback when inputs missing
fb = ad.fallback_for_missing_inputs(["GAME_DESIGN.md"])
check("fallback_blocked", fb is not None and fb["action"] == "blocked",
      "missing input must block, not fabricate")

# 3. good fixture passes full gate
text, tags = load("good_lantern_moth.md")
ok, errs = ad.validate_art_direction(text, tags)
check("good_fixture_passes", ok, f"unexpected errors: {errs}")

# 4. missing section rejected
text, tags = load("bad_missing_section.md")
ok, errs = ad.validate_art_direction(text, tags)
check("missing_section_rejected", not ok and any("关键游戏时刻" in e for e in errs),
      f"errors: {errs}")

# 5. required fields present in good
text, tags = load("good_lantern_moth.md")
check("fields_present", ad.check_fields(text) == [], "targetFinish/experienceProfile required")

# 6. targetFinish value validated
check("target_finish_valid", ad.check_target_finish(text) is None, "stylized allowed")
bad_tf = "targetFinish: neon\n"
check("target_finish_invalid", ad.check_target_finish(bad_tf) is not None,
      "unknown targetFinish must fail")

# 7. narrative layer required for hybrid
check("narrative_needed", ad.needs_narrative_layer(text), "hybrid needs narrative layer")
check("narrative_ok", ad.check_narrative_layer(text) is None, "good fixture has narrative layer")

# 8. color-only encoding rejected
text, tags = load("bad_color_only.md")
ok, errs = ad.validate_art_direction(text, tags)
check("color_only_rejected", not ok and any("color_only_encoding" in e for e in errs),
      f"errors: {errs}")

# 9. low-motion missing rejected
text, tags = load("bad_no_low_motion.md")
ok, errs = ad.validate_art_direction(text, tags)
check("low_motion_required", any("low_motion_covered" in e for e in errs),
      "missing low-motion expression must fail")

# 10. spoiler leak rejected
check("spoiler_rejected", ad.check_constraints({"spoiler_leak": True, "low_motion_covered": True,
      "brightness_contrast": True}) != [], "spoiler leak must be a violation")

# 11. unimplemented mechanic promise rejected
check("promise_rejected", ad.check_constraints({"promise_unimplemented": True,
      "low_motion_covered": True, "brightness_contrast": True}) != [],
      "promising unimplemented mechanic must fail")

# 12. shrink-font/hide rejected
check("shrink_font_rejected", ad.check_constraints({"shrink_font_hide": True,
      "low_motion_covered": True, "brightness_contrast": True}) != [],
      "hiding controls must fail")

# 13. fixed video fake interaction rejected
check("fixed_video_rejected", ad.check_constraints({"fixed_video_fake_interaction": True,
      "low_motion_covered": True, "brightness_contrast": True}) != [],
      "fixed video faking interaction must fail")

# 14. voice needs subtitle/mute path
check("voice_subtitle_required", ad.check_constraints({"has_voice": True,
      "voice_with_subtitle_mute": False, "low_motion_covered": True,
      "brightness_contrast": True}) != [], "voice without subtitle/mute must fail")

# 15. visual targets gate: not needed -> only ART_DIRECTION
check("targets_gate_off", ad.output_paths({}) == [ad.ART_DIRECTION_PATH],
      "no targets unless high-risk ambiguity")

# 16. visual targets gate: needed -> both files
check("targets_gate_on", ad.output_paths({"high_risk_ambiguity": True}) ==
      [ad.ART_DIRECTION_PATH, ad.VISUAL_TARGETS_PATH], "targets file required")

# 17. good visual targets pass
text, tags = load("good_visual_targets.md")
ok, errs = ad.validate_art_direction(text, tags)
check("good_targets_pass", ok, f"unexpected errors: {errs}")

# 18. poster-only targets rejected
text, tags = load("bad_visual_targets_poster.md")
ok, errs = ad.validate_art_direction(text, tags)
check("poster_targets_rejected", not ok and any("actual game UI" in e for e in errs),
      f"errors: {errs}")

# 19. output path constant
check("art_direction_path", ad.ART_DIRECTION_PATH == "design/ART_DIRECTION.md",
      "skill writes design/ART_DIRECTION.md")

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
