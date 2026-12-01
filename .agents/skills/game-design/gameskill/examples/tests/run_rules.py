import os
import sys

HERE = os.path.dirname(__file__)
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import gdd  # noqa: E402

FIX = os.path.join(EXAMPLES, "fixtures")
ROUTING = os.path.join(EXAMPLES, "evals", "routing.yaml")


def load(name):
    import json
    with open(os.path.join(FIX, name), "r", encoding="utf-8") as fh:
        return json.load(fh)


def main():
    passed = 0
    total = 0
    failures = []

    def check(name, cond, detail=""):
        nonlocal passed, total
        total += 1
        if cond:
            passed += 1
            print(f"PASS {name}")
        else:
            failures.append(name)
            print(f"FAIL {name}: {detail}")

    good = load("good_lantern_moth.json")
    missing = load("bad_missing_field.json")
    magic = load("bad_magic_number.json")
    insolvent = load("bad_insolvent.json")

    # Critical Rule: all six mechanic fields required.
    check("mechanic_fields_good", gdd.check_mechanic_fields(good) == [],
          gdd.check_mechanic_fields(good))
    errs = gdd.check_mechanic_fields(missing)
    check("mechanic_fields_missing_rejected",
          any("failure_states" in e for e in errs), errs)

    # Critical Rule: every economy variable has a rationale.
    check("economy_rationale_good", gdd.check_economy_rationale(good) == [],
          gdd.check_economy_rationale(good))

    # Critical Rule: numbers stay [PLACEHOLDER] until playtested.
    check("placeholder_good", gdd.check_placeholder_rule(good) == [],
          gdd.check_placeholder_rule(good))
    errs = gdd.check_placeholder_rule(magic)
    check("placeholder_magic_number_rejected", len(errs) > 0, errs)

    # Success Metric: economy solvent across all modeled paths.
    check("solvency_good", gdd.check_solvency(good) == [],
          gdd.check_solvency(good))
    errs = gdd.check_solvency(insolvent)
    check("solvency_insolvent_rejected", len(errs) > 0, errs)

    # Output format: required headings.
    check("headings_good", gdd.check_headings(good) == [],
          gdd.check_headings(good))
    no_head = dict(good)
    no_head["headings"] = ["Core Loop"]
    check("headings_missing_rejected", len(gdd.check_headings(no_head)) > 0)

    # Top-level verdicts.
    ok, _ = gdd.validate(good)
    check("verdict_good_accept", ok is True)
    ok, _ = gdd.validate(missing)
    check("verdict_missing_reject", ok is False)
    ok, _ = gdd.validate(magic)
    check("verdict_magic_reject", ok is False)
    ok, _ = gdd.validate(insolvent)
    check("verdict_insolvent_reject", ok is False)

    # Playtested numbers are allowed to be real.
    played = load("good_lantern_moth.json")
    played["economy"]["variables"][0]["value"] = 7
    played["economy"]["variables"][0]["playtested"] = True
    check("placeholder_playtested_allowed",
          gdd.check_placeholder_rule(played) == [],
          gdd.check_placeholder_rule(played))

    # Routing lists load.
    routing = gdd.load_routing(ROUTING)
    check("routing_should_fire_count",
          len(routing["should_fire"]) == 8, routing["should_fire"])
    check("routing_should_not_fire_count",
          len(routing["should_not_fire"]) == 3, routing["should_not_fire"])
    check("routing_should_not_fire_expect",
          routing["should_not_fire"][0].get("expect") == "level-design",
          routing["should_not_fire"][0])

    # Bare-number detector sanity.
    check("bare_number_detects", gdd.has_bare_number("cost 3") is True)
    check("bare_number_ignores_placeholder",
          gdd.has_bare_number("[PLACEHOLDER]") is False)

    print(f"RESULT {passed}/{total}")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
