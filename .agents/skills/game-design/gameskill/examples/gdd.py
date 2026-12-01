"""Deterministic encoding of the game-design skill's checkable rules.

The skill is prose; here we encode only its *concrete* rules:
  - Critical Rules: every mechanic has purpose, player experience goal,
    inputs, outputs, edge cases, failure states.
  - Every economy variable has a rationale (no magic numbers).
  - All numerical values start as [PLACEHOLDER] until marked playtested.
  - Success Metrics: economy stays solvent across all modeled player paths.
  - Output format: required headings.
  - Routing: load evals/routing.yaml should_fire / should_not_fire.

Content judgement (is the purpose *good*?) is NOT inferred from prose.
Fixtures carry explicit tags/fields (e.g. "playtested": true) that a real
agent would set after review; we only check the structural rules.
"""

import os
import re

PLACEHOLDER = "[PLACEHOLDER]"

# Critical Rules: required fields for every mechanic.
MECHANIC_FIELDS = (
    "purpose",
    "player_experience_goal",
    "inputs",
    "outputs",
    "edge_cases",
    "failure_states",
)

# Output format: headings the GDD must lead with / contain.
REQUIRED_HEADINGS = (
    "Core Loop",
    "Mechanics",
    "Economy",
    "Success Metrics",
    "Assumptions",
    "Open Questions",
)

# A numeric literal that is NOT wrapped in [PLACEHOLDER].
_NUMBER_RE = re.compile(r"(?<!\[PLACEHOLDER\])\b\d+(?:\.\d+)?\b")


# ---------------------------------------------------------------------------
# Routing (evals/routing.yaml)
# ---------------------------------------------------------------------------
def load_routing(path):
    """Parse the tiny routing.yaml (two top-level lists) without PyYAML.

    Returns {"should_fire": [...], "should_not_fire": [...]}.
    should_not_fire entries are dicts with prompt/expect.
    """
    with open(path, "r", encoding="utf-8") as fh:
        lines = fh.read().splitlines()

    result = {"should_fire": [], "should_not_fire": []}
    section = None
    pending = None
    for raw in lines:
        line = raw.rstrip()
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if not line.startswith(" "):
            key = line.split(":", 1)[0].strip()
            section = key if key in result else None
            continue
        stripped = line.strip()
        if section == "should_fire":
            if stripped.startswith("- "):
                result["should_fire"].append(_unquote(stripped[2:]))
        elif section == "should_not_fire":
            if stripped.startswith("- "):
                pending = {}
                result["should_not_fire"].append(pending)
                stripped = stripped[2:]
            if pending is not None and ":" in stripped:
                k, v = stripped.split(":", 1)
                pending[k.strip()] = _unquote(v.strip())
    return result


def _unquote(s):
    s = s.strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in "'\"":
        return s[1:-1]
    return s


# ---------------------------------------------------------------------------
# Numeric / placeholder rules
# ---------------------------------------------------------------------------
def has_bare_number(value):
    """True if a value contains a number not wrapped in [PLACEHOLDER]."""
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return True
    if isinstance(value, str):
        return bool(_NUMBER_RE.search(value))
    return False


def check_placeholder_rule(gdd):
    """All numerical values start as [PLACEHOLDER] until playtested.

    A value is allowed to be a real number only if its owning object is
    explicitly tagged playtested=True (agent-set after playtest).
    Returns list of error strings.
    """
    errors = []
    for mech in gdd.get("mechanics", []):
        playtested = bool(mech.get("playtested", False))
        for field, val in mech.items():
            if field in ("playtested", "name"):
                continue
            if has_bare_number(val) and not playtested:
                errors.append(
                    f"mechanic {mech.get('name')!r} field {field!r} has a "
                    f"bare number but is not playtested"
                )
    for var in gdd.get("economy", {}).get("variables", []):
        playtested = bool(var.get("playtested", False))
        if has_bare_number(var.get("value")) and not playtested:
            errors.append(
                f"economy variable {var.get('name')!r} has a bare number "
                f"but is not playtested"
            )
    return errors


# ---------------------------------------------------------------------------
# Mechanic / economy validation
# ---------------------------------------------------------------------------
def check_mechanic_fields(gdd):
    """Every mechanic documented with all six required fields, non-empty."""
    errors = []
    for mech in gdd.get("mechanics", []):
        name = mech.get("name", "<unnamed>")
        for field in MECHANIC_FIELDS:
            val = mech.get(field)
            if val is None or (isinstance(val, (str, list)) and len(val) == 0):
                errors.append(f"mechanic {name!r} missing field {field!r}")
    return errors


def check_economy_rationale(gdd):
    """Every economy variable has a rationale (no magic numbers)."""
    errors = []
    for var in gdd.get("economy", {}).get("variables", []):
        name = var.get("name", "<unnamed>")
        rationale = var.get("rationale")
        if not rationale or not str(rationale).strip():
            errors.append(f"economy variable {name!r} has no rationale")
    return errors


def check_headings(gdd):
    """Output format: required headings present."""
    headings = set(gdd.get("headings", []))
    return [f"missing heading {h!r}" for h in REQUIRED_HEADINGS if h not in headings]


# ---------------------------------------------------------------------------
# Economy solvency simulation (Success Metrics)
# ---------------------------------------------------------------------------
def simulate_path(economy, path):
    """Run one modeled player path; return final balance.

    economy: {"start": int, "variables": [{"name","value"}...]}
    path: list of {"delta": int} steps (agent-modeled player actions).
    Solvent means balance never drops below 0 at any step.
    """
    balance = economy["start"]
    for step in path:
        balance += step["delta"]
        if balance < 0:
            return balance
    return balance


def check_solvency(gdd):
    """Economy remains solvent across all modeled player paths."""
    economy = gdd.get("economy", {})
    paths = economy.get("paths", [])
    if not paths:
        return ["no modeled player paths to check solvency"]
    errors = []
    for i, path in enumerate(paths):
        final = simulate_path(economy, path)
        if final < 0:
            errors.append(f"path {i} goes insolvent (balance {final})")
    return errors


# ---------------------------------------------------------------------------
# Top-level validator
# ---------------------------------------------------------------------------
def validate(gdd):
    """Return (ok, errors). ok is True only if errors is empty."""
    errors = []
    errors += check_headings(gdd)
    errors += check_mechanic_fields(gdd)
    errors += check_economy_rationale(gdd)
    errors += check_placeholder_rule(gdd)
    errors += check_solvency(gdd)
    return (len(errors) == 0, errors)


def verdict(gdd):
    ok, errors = validate(gdd)
    return "ACCEPT" if ok else "REJECT", errors
