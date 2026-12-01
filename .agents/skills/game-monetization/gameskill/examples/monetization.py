"""Deterministic rules for the game-monetization skill.

Each function encodes a concrete, checkable rule from upstream/SKILL.md.
Content judgement (e.g. "is this cosmetic actually vanity-only?") is NOT
inferred from prose: fixtures carry explicit boolean/tag fields for that,
and the validators only check those fields plus the numeric rules.
"""

from __future__ import annotations

import re

# --- Constants taken verbatim from the skill -------------------------------

# Step 1: the 3 ethical models.
ETHICAL_MODELS = ("premium_upfront", "f2p_cosmetic_battlepass", "subscription_season")

# Step 1: premium upfront price band ($20-$70).
PREMIUM_PRICE_MIN = 20.0
PREMIUM_PRICE_MAX = 70.0

# Step 1: probability transparency, displayed down to 0.01%.
ODDS_DISPLAY_STEP = 0.01

# Step 2: battle pass premium track cost ($10 / ~1,000 hard currency).
PREMIUM_PASS_PRICE = 10.0
PREMIUM_PASS_HARD_CURRENCY = 1000

# Step 2: completion horizon 50-70 hours across a 90-day season, 100 tiers.
COMPLETION_HOURS_MIN = 50
COMPLETION_HOURS_MAX = 70
SEASON_DAYS = 90
TIER_COUNT = 100

# Step 3: two-currency system.
CURRENCY_TYPES = ("soft", "hard")

# Step 4: direct purchase must be supported for all featured cosmetics.
# (checked via explicit `direct_purchase` flag on each store item)

# Deliverable format: required top-level sections of MONETIZATION-SPEC.md.
REQUIRED_SECTIONS = (
    "1. Core Model & Ethical Guarantees",
    "2. Currency Architecture",
    "3. Seasonal Battle Pass Progression",
    "4. Storefront Pricing & Transparency",
)

SPEC_FILENAME = "MONETIZATION-SPEC.md"


# --- Routing / categorisation (from evals/routing.yaml) --------------------

_ROUTE_KEYWORDS = (
    "battle pass", "battlepass", "currency", "sink", "inflation", "gacha",
    "drop rate", "pity", "cosmetic", "microtransaction", "store rotation",
    "live-ops", "iap", "in-app purchase", "virtual economy", "free-to-play",
    "pay-to-win", "monetiz",
)
_NOT_ROUTE_KEYWORDS = ("saas", "customer acquisition", "startup")


def should_route(prompt: str) -> bool:
    """True if the prompt belongs to game-monetization (routing.yaml)."""
    low = prompt.lower()
    if any(k in low for k in _NOT_ROUTE_KEYWORDS):
        return False
    return any(k in low for k in _ROUTE_KEYWORDS)


# --- Spec structure validation ---------------------------------------------

def missing_sections(spec_markdown: str) -> list[str]:
    """Return required sections absent from the spec (Deliverable Format)."""
    return [s for s in REQUIRED_SECTIONS if s not in spec_markdown]


def spec_filename_ok(name: str) -> bool:
    return name == SPEC_FILENAME


# --- Step 1: model & guardrails --------------------------------------------

def model_ok(model: str) -> bool:
    return model in ETHICAL_MODELS


def premium_price_ok(price: float) -> bool:
    return PREMIUM_PRICE_MIN <= price <= PREMIUM_PRICE_MAX


def odds_display_ok(odds: list[float]) -> bool:
    """Each displayed probability must be a multiple of 0.01% and in (0,100]."""
    for p in odds:
        if p <= 0 or p > 100:
            return False
        # multiple of 0.01 within float tolerance
        steps = round(p / ODDS_DISPLAY_STEP)
        if abs(steps * ODDS_DISPLAY_STEP - p) > 1e-9:
            return False
    return True


def minor_protection_ok(plan: dict) -> bool:
    """Spending velocity cap + parental verification gate must both exist."""
    return bool(plan.get("spending_cap")) and bool(plan.get("parental_gate"))


def p2w_ok(plan: dict) -> bool:
    """Zero pay-to-win: no item may grant statistical/competitive power."""
    return not any(item.get("grants_power") for item in plan.get("store_items", []))


# --- Step 2: battle pass ----------------------------------------------------

def completion_hours_ok(hours: float) -> bool:
    return COMPLETION_HOURS_MIN <= hours <= COMPLETION_HOURS_MAX


def pass_recirculation_ok(bp: dict) -> bool:
    """Premium pass must return enough hard currency to fund the next pass."""
    return bp.get("earned_hard_currency", 0) >= PREMIUM_PASS_HARD_CURRENCY


def pass_price_ok(bp: dict) -> bool:
    return abs(bp.get("price_usd", -1) - PREMIUM_PASS_PRICE) < 1e-9


def tier_count_ok(bp: dict) -> bool:
    return bp.get("tier_count") == TIER_COUNT


# --- Step 3: currency sinks -------------------------------------------------

def soft_currency_balanced(gen: float, sink: float, tol: float = 0.10) -> bool:
    """Sinks must match generation within tolerance to prevent inflation."""
    if gen <= 0:
        return False
    return abs(gen - sink) / gen <= tol


def currency_types_ok(currencies: list[dict]) -> bool:
    """Exactly one soft and one hard currency, each with a source and sink."""
    types = sorted(c.get("type") for c in currencies)
    if types != ["hard", "soft"]:
        return False
    return all(c.get("source") and c.get("sinks") for c in currencies)


# --- Step 4: storefront -----------------------------------------------------

def direct_purchase_ok(plan: dict) -> bool:
    """All featured cosmetics must be directly purchasable."""
    return all(item.get("direct_purchase") for item in plan.get("store_items", []))


def price_ladder_ok(items: list[dict]) -> bool:
    """Tiers must be strictly increasing in price (Common<Rare<Legendary)."""
    order = {"common": 0, "rare": 1, "legendary": 2}
    priced = sorted(items, key=lambda i: order.get(i.get("tier"), 99))
    prices = [i.get("price_gems", 0) for i in priced]
    return all(prices[i] < prices[i + 1] for i in range(len(prices) - 1))


# --- Revenue / price check --------------------------------------------------

def gems_to_usd(gems: int, gems_per_usd: int = 100) -> float:
    """$1 = 100 Gems (Step 3 hard currency table)."""
    return round(gems / gems_per_usd, 2)


def revenue_estimate(units: dict[str, int], items: list[dict]) -> float:
    """Sum units_sold * price for each item id, in USD."""
    by_id = {i["id"]: i for i in items}
    total = 0.0
    for item_id, qty in units.items():
        item = by_id.get(item_id)
        if item is None:
            continue
        total += qty * gems_to_usd(item["price_gems"])
    return round(total, 2)


# --- Full validation & verdict ---------------------------------------------

def validate_plan(plan: dict) -> dict:
    """Run all gates; return {'verdict': 'PASS'|'REJECT', 'reasons': [...]}."""
    reasons: list[str] = []

    if not model_ok(plan.get("model", "")):
        reasons.append("model not one of the 3 ethical models")
    if plan.get("model") == "premium_upfront" and not premium_price_ok(
        plan.get("premium_price", 0)
    ):
        reasons.append("premium price outside $20-$70")
    if not p2w_ok(plan):
        reasons.append("pay-to-win: item grants competitive power")
    if not minor_protection_ok(plan):
        reasons.append("missing spending cap or parental gate")
    if plan.get("has_loot_boxes") and not odds_display_ok(plan.get("odds", [])):
        reasons.append("loot box odds not disclosed to 0.01%")

    bp = plan.get("battle_pass", {})
    if bp:
        if not tier_count_ok(bp):
            reasons.append("battle pass tier count != 100")
        if not completion_hours_ok(bp.get("completion_hours", 0)):
            reasons.append("completion horizon outside 50-70 hours")
        if not pass_recirculation_ok(bp):
            reasons.append("premium pass does not recirculate 1000 hard currency")
        if not pass_price_ok(bp):
            reasons.append("premium pass price != $10")

    if not currency_types_ok(plan.get("currencies", [])):
        reasons.append("currency architecture not one soft + one hard")
    if not soft_currency_balanced(
        plan.get("soft_generation", 0), plan.get("soft_sink", 0)
    ):
        reasons.append("soft currency sinks do not match generation")

    if not direct_purchase_ok(plan):
        reasons.append("featured cosmetic lacks direct purchase")
    if not price_ladder_ok(plan.get("store_items", [])):
        reasons.append("price ladder not strictly increasing")

    return {"verdict": "REJECT" if reasons else "PASS", "reasons": reasons}
