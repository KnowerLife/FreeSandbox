import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import concept  # noqa: E402

FIX = os.path.join(EXAMPLES, "fixtures")


def load(name):
    return concept.load_fixture(os.path.join(FIX, name + ".json"))


def run():
    passed = 0
    total = 0

    def check(name, cond, detail=""):
        nonlocal passed, total
        total += 1
        if cond:
            passed += 1
            print(f"PASS {name}")
        else:
            print(f"FAIL {name}: {detail}")

    # 1. gate: missing brief must stop and report gap
    ok, missing = concept.gate_inputs(FIX)
    check("gate_missing_brief_stops", (not ok) and concept.PRODUCT_BRIEF in missing,
          f"ok={ok} missing={missing}")

    # 2. gate: a folder with both files passes (use examples dir itself as stand-in)
    tmp = os.path.join(FIX, "_gate_ok")
    os.makedirs(tmp, exist_ok=True)
    for n in (concept.SOURCE_BIBLE, concept.PRODUCT_BRIEF):
        with open(os.path.join(tmp, n), "w", encoding="utf-8") as fh:
            fh.write("x\n")
    ok2, missing2 = concept.gate_inputs(tmp)
    check("gate_both_present_passes", ok2 and not missing2, f"missing={missing2}")

    good = load("good_lantern_moth")
    brief = good["brief"]
    conc = good["concept"]

    # 3. output path is concepts/CONCEPT.md
    check("output_path_concepts_concept_md",
          concept.CONCEPT_PATH == os.path.join("concepts", "CONCEPT.md"),
          concept.CONCEPT_PATH)

    # 4. all 7 required sections present in good fixture
    check("sections_all_seven_present", concept.check_sections(conc) == [],
          str(concept.check_sections(conc)))

    # 5. missing section detected
    broken = dict(conc)
    broken.pop("precedents")
    check("sections_missing_detected", "precedents" in concept.check_sections(broken),
          str(concept.check_sections(broken)))

    # 6. candidate card has all required fields
    card = conc["candidate_cards"][0]
    check("card_all_fields_present", concept.check_card(card) == [],
          str(concept.check_card(card)))

    # 7. card missing a field is flagged
    bad_card = dict(card)
    bad_card.pop("world_response")
    check("card_missing_field_flagged",
          any("world_response" in p for p in concept.check_card(bad_card)),
          str(concept.check_card(bad_card)))

    # 8. experienceProfile must be one of the three
    bad_prof = dict(card)
    bad_prof["experienceProfile"] = "action-led"
    check("profile_enum_enforced",
          any("bad_profile" in p for p in concept.check_card(bad_prof)),
          str(concept.check_card(bad_prof)))

    # 9. signature_command N/A accepted (system-led fixture)
    sysled = load("good_system_led")["concept"]["candidate_cards"][0]
    check("signature_command_NA_accepted", concept.check_card(sysled) == [],
          str(concept.check_card(sysled)))

    # 10. signature_command dict must have id/label/intents
    bad_sc = dict(card)
    bad_sc["signature_command"] = {"id": "shelter"}
    check("signature_command_fields_required",
          any("signature_command_missing" in p for p in concept.check_card(bad_sc)),
          str(concept.check_card(bad_sc)))

    # 11. narrative-led needs branch structure + content budget
    narr = dict(card)
    narr.pop("branch_structure")
    check("narrative_needs_branch_and_budget",
          concept.narrative_needs_branch(narr) is False,
          "expected False when branch_structure missing")

    # 12. system-led does not need branch structure
    check("system_led_no_branch_needed",
          concept.narrative_needs_branch(sysled) is True, "expected True")

    # 13. hard veto: railroad fixture is eliminated
    rail = load("bad_vetoed_railroad")["concept"]["candidate_cards"][0]
    fired = concept.apply_hard_vetoes(rail)
    check("veto_paid_railroad_fires",
          "intervention_is_paid_railroad" in fired, str(fired))

    # 14. all-vetoed -> no_viable_direction
    rail_conc = load("bad_vetoed_railroad")["concept"]
    res = concept.select(rail_conc["candidate_cards"], "quick")
    check("all_vetoed_no_viable_direction",
          res["verdict"] == "no_viable_direction", str(res))

    # 15. quick mode auto-selects strongest evidence
    res2 = concept.select(conc["candidate_cards"], "quick")
    check("quick_autoselects", res2["verdict"] == "selected" and res2["chosen"] == "carrier",
          str(res2))

    # 16. director mode recommends and awaits user
    res3 = concept.select(conc["candidate_cards"], "director")
    check("director_recommends_await_user",
          res3["verdict"] == "recommended_await_user", str(res3))

    # 17. locked dimension conflict detected (bad_locked_conflict)
    lc = load("bad_locked_conflict")
    conflicts = concept.check_locked_inherited(lc["brief"], lc["concept"])
    check("locked_conflict_detected", "platform" in conflicts, str(conflicts))

    # 18. good fixture has no locked conflict
    check("locked_inherited_ok", concept.check_locked_inherited(conc, brief) == [],
          str(concept.check_locked_inherited(conc, brief)))

    # 19. minimal slice within duration cap
    check("slice_within_duration_cap", concept.slice_within_brief(card, brief) == [],
          str(concept.slice_within_brief(card, brief)))

    # 20. slice exceeding cap flagged
    over = dict(card)
    over["minimal_slice"] = {"duration_min": 99, "needs_unavailable_tools": False}
    check("slice_exceeds_cap_flagged",
          "slice_exceeds_duration_cap" in concept.slice_within_brief(over, brief),
          str(concept.slice_within_brief(over, brief)))

    # 21. full pipeline: good passes, bad_locked_conflict fails
    good_res = concept.validate_concept(conc, brief, "quick")
    bad_res = concept.validate_concept(lc["concept"], lc["brief"], "quick")
    check("pipeline_good_ok", good_res["ok"] is True, str(good_res["problems"]))
    check("pipeline_locked_conflict_rejected", bad_res["ok"] is False,
          str(bad_res["problems"]))

    # 22. output language follows brief lock, no default zh
    check("language_follows_brief", concept.output_language(brief) == "en",
          concept.output_language(brief))

    print(f"RESULT {passed}/{total}")
    if passed != total:
        sys.exit(1)


if __name__ == "__main__":
    run()
