import os
import sys
import json

HERE = os.path.dirname(__file__)
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import monetization as m

FIX = os.path.join(EXAMPLES, "fixtures")


def load(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return json.load(f)


def read(name):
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


# --- routing (routing.yaml) ---
check("route_battle_pass_fires",
      m.should_route("design an ethical battle pass progression system"),
      "expected route True")
check("route_saas_not_fire",
      not m.should_route("determine SaaS subscription pricing and packaging tiers"),
      "expected route False")

# --- spec structure (Deliverable Format) ---
spec = read("spec_lantern_moth.md")
check("spec_has_all_sections", m.missing_sections(spec) == [],
      f"missing {m.missing_sections(spec)}")
check("spec_filename", m.spec_filename_ok("MONETIZATION-SPEC.md"),
      "filename mismatch")
check("spec_missing_section_detected",
      m.missing_sections("# x\n## 1. Core Model & Ethical Guarantees\n") != [],
      "should detect missing sections")

# --- Step 1 guardrails ---
check("model_ethical", m.model_ok("f2p_cosmetic_battlepass"),
      "model rejected")
check("premium_price_band", m.premium_price_ok(40) and not m.premium_price_ok(80),
      "price band wrong")
check("odds_001_step", m.odds_display_ok([0.5, 1.25, 0.01]),
      "valid odds rejected")
check("odds_bad_step", not m.odds_display_ok([1.234]),
      "1.234% should be rejected")

# --- Step 2 battle pass ---
check("completion_hours_band",
      m.completion_hours_ok(60) and not m.completion_hours_ok(120),
      "hours band wrong")
check("pass_recirculation",
      m.pass_recirculation_ok({"earned_hard_currency": 1000}),
      "recirculation failed")

# --- Step 3 currency ---
check("soft_currency_balanced",
      m.soft_currency_balanced(1000, 950) and not m.soft_currency_balanced(1000, 500),
      "balance check wrong")

# --- Step 4 storefront ---
good = load("good_lantern_moth.json")
check("price_ladder_increasing", m.price_ladder_ok(good["store_items"]),
      "ladder not increasing")
check("direct_purchase_all", m.direct_purchase_ok(good),
      "direct purchase missing")

# --- revenue / price check ---
check("gems_to_usd", m.gems_to_usd(1800) == 18.0, "conversion wrong")
rev = m.revenue_estimate({"legend_moth": 10, "common_glow": 5}, good["store_items"])
check("revenue_estimate", rev == 195.0, f"got {rev}")

# --- full verdicts ---
check("good_plan_passes", m.validate_plan(good)["verdict"] == "PASS",
      str(m.validate_plan(good)["reasons"]))
bad_p2w = load("bad_p2w_lantern_moth.json")
check("bad_p2w_rejected", m.validate_plan(bad_p2w)["verdict"] == "REJECT",
      "p2w plan should reject")
bad_odds = load("bad_odds_lantern_moth.json")
check("bad_odds_rejected", m.validate_plan(bad_odds)["verdict"] == "REJECT",
      "bad odds plan should reject")
bad_grind = load("bad_grind_lantern_moth.json")
check("bad_grind_rejected", m.validate_plan(bad_grind)["verdict"] == "REJECT",
      "grind plan should reject")

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
