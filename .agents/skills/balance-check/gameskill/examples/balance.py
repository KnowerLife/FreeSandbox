#!/usr/bin/env python3
"""The decision rules of the balance-check skill as runnable code.

The skill itself is a procedure for an agent. This file turns its Phase 4/5
rules into a checker so you can see the verdict logic on real numbers and
reuse it in CI. Input is one JSON file (no third-party packages):

{
  "targets":   {"<value name>": [min, max], ...},     # registry / GDD ranges
  "values":    {"<value name>": number, ...},        # data-file values
  "combat":    [{"name", "damage", "rate", "range", "cost"}],
  "economy":   {"faucets": {"name": per_hour}, "sinks": {"name": per_hour}},
  "progression": {"xp_per_level": [...], "power_per_level": [...]}
}
Any section may be missing; a missing section is NOT ASSESSED, never HEALTHY.
"""
import json, sys

RANK = {"CRITICAL ISSUES": 3, "CONCERNS": 2, "NOT ASSESSED": 1, "HEALTHY": 0}


def dps(w):
    return w["damage"] * w["rate"]


def dominates(a, b):
    """a is at least as good as b on every axis and better on one (cost: lower is better)."""
    ge = [dps(a) >= dps(b), a["range"] >= b["range"], a["cost"] <= b["cost"]]
    gt = [dps(a) > dps(b), a["range"] > b["range"], a["cost"] < b["cost"]]
    return all(ge) and any(gt)


def check(data):
    report = {"outliers": [], "not_judged": [], "degenerate": [], "progression": [],
              "not_assessed": [], "economy": {}}
    if not data or not any(data.get(k) for k in ("values", "combat", "economy", "progression")):
        report["verdict"] = "NOT ASSESSED"
        report["not_assessed"].append("all inputs ABSENT")
        return report
    targets = data.get("targets", {})
    values = data.get("values", {})
    if values and not targets:
        report["not_assessed"].append("Outliers Detected: NOT ASSESSED — NO DATA (no targets)")
    for k, v in values.items():
        if k not in targets:
            if targets:
                report["not_judged"].append(f"{k}: no stated range — not judged")
            continue
        lo, hi = targets[k]
        if not lo <= v <= hi:
            report["outliers"].append({"value": k, "expected": [lo, hi], "actual": v})

    combat = data.get("combat", [])
    for a in combat:
        others = [b for b in combat if b is not a]
        if others and all(dominates(a, b) for b in others):
            report["degenerate"].append(f"{a['name']} dominates every alternative")

    eco = data.get("economy")
    if eco:
        inflow = sum(eco.get("faucets", {}).values())
        outflow = sum(eco.get("sinks", {}).values())
        report["economy"] = {"in_per_hour": inflow, "out_per_hour": outflow,
                             "after_10h": (inflow - outflow) * 10}
        if inflow > 0 and outflow == 0:
            report["degenerate"].append("economy loop with no sink")
        elif outflow and inflow / outflow > 2:
            report["progression"].append(f"faucets are {inflow / outflow:.1f}x sinks: currency piles up")

    prog = data.get("progression")
    if prog:
        p = prog["power_per_level"]
        gains = [b - a for a, b in zip(p, p[1:])]
        mean = sum(gains) / len(gains)
        run = 0
        for i, g in enumerate(gains, start=2):
            run = run + 1 if g <= 0.1 * mean else 0
            if run == 3:
                report["progression"].append(f"dead zone ending at level {i}")
            if g >= 3 * mean:
                report["progression"].append(f"power spike at level {i} ({g:g} vs mean {mean:.1f})")
        if any(x <= 0 for x in prog.get("xp_per_level", [1])):
            report["degenerate"].append("progression cannot be completed (a level needs no or negative XP)")

    if report["degenerate"]:
        verdict = "CRITICAL ISSUES"
    elif report["outliers"] or report["progression"]:
        verdict = "CONCERNS"
    elif report["not_assessed"] or report["not_judged"]:
        verdict = "NOT ASSESSED"
    else:
        verdict = "HEALTHY"
    report["verdict"] = verdict
    return report


if __name__ == "__main__":
    data = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else {}
    print(json.dumps(check(data), indent=2, ensure_ascii=False))
