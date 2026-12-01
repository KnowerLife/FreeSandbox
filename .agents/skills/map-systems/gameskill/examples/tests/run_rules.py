import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import map_systems as ms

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
    with open(os.path.join(FIX, fn), encoding="utf-8") as f:
        return json.load(f)


good = load("good_lantern_moth.json")
cycle = load("bad_cycle.json")
extra = load("bad_extra_column.json")
nocon = load("bad_missing_concept.json")
minimal = load("good_minimal_brief.json")

# --- config defaults ---
cfg = ms.resolve_config()
check("config-default-review-solo", cfg["review_mode"] == "solo", cfg["review_mode"])
check("config-default-automation-collaborative", cfg["automation"] == "collaborative", cfg["automation"])
cfg2 = ms.resolve_config({"review_mode": "full"})
check("config-review-override", cfg2["review_mode"] == "full", cfg2["review_mode"])

# --- review-mode gating ---
run_full, skip_full = ms.gates_to_run("full")
check("gates-full-runs-both", set(run_full) == {"TD-SYSTEM-BOUNDARY", "PR-SCOPE"}, run_full)
run_solo, skip_solo = ms.gates_to_run("solo")
check("gates-solo-skips-both", run_solo == [] and len(skip_solo) == 2, skip_solo)
run_lean, _ = ms.gates_to_run("lean")
check("gates-lean-skips-both", run_lean == [], run_lean)
check("gate-skip-note-solo",
      ms.gate_note("TD-SYSTEM-BOUNDARY", "solo") == "TD-SYSTEM-BOUNDARY skipped — Solo mode.",
      ms.gate_note("TD-SYSTEM-BOUNDARY", "solo"))
check("phases-all-modes", ms.phases_to_run("solo") == [1, 2, 3, 4, 5, 6], ms.phases_to_run("solo"))

# --- workflow requirement ---
check("workflow-standard-requires-index", ms.workflow_requires_index("standard") is True)
check("workflow-minimal-not-required", ms.workflow_requires_index("minimal") is False)

# --- concept fallback ---
ok, path, msg = ms.check_concept(lambda p: False, "standard")
check("concept-missing-fails", ok is False and msg == ms.CONCEPT_MISSING_MSG, msg)
ok2, path2, _ = ms.check_concept(lambda p: True, "minimal")
check("concept-minimal-reads-brief", ok2 and path2 == "design/game-brief.md", path2)

# --- template sections ---
ok, detail = ms.validate_index_sections(good["headings"])
check("index-sections-required", ok, detail)
ok, detail = ms.validate_index_sections(["Overview", "Systems Enumeration"])
check("index-sections-missing-rejected", ok is False, detail)

# --- enumeration columns ---
ok, detail = ms.validate_enum_columns(good["enum_columns"])
check("enum-columns-contract", ok, detail)
ok, detail = ms.validate_enum_columns(extra["enum_columns"])
check("enum-extra-column-rejected", ok is False and "Description" in detail, detail)

# --- dependency ordering ---
check("cycle-detected", len(ms.find_cycles(cycle["systems"], cycle["deps"])) > 0,
      ms.find_cycles(cycle["systems"], cycle["deps"]))
check("good-no-cycle", ms.find_cycles(good["systems"], good["deps"]) == [],
      ms.find_cycles(good["systems"], good["deps"]))
layers = {s: ms.assign_layer(s, good["deps"], good["systems"]) for s in good["systems"]}
check("layer-foundation-first", layers["Light Core"] == "Foundation", layers)
ok, detail = ms.validate_layers(good["systems"], good["deps"], layers)
check("layers-valid-order", ok, detail)
check("bottleneck-light-core", "Light Core" in ms.bottlenecks(good["systems"], good["deps"]),
      ms.bottlenecks(good["systems"], good["deps"]))
check("leaf-hud", "HUD" in ms.leaves(good["systems"], good["deps"]),
      ms.leaves(good["systems"], good["deps"]))

# --- priority + design order ---
order = ms.design_order(good["systems"], good["deps"], good["priority"], layers)
check("design-order-mvp-foundation-first", order[0] == "Light Core", order)
check("priority-valid", ms.validate_priority("MVP")[0] and not ms.validate_priority("Soon")[0])

# --- verdicts ---
check("verdict-reject-blocks", ms.gate_blocks_write("REJECT") is True)
check("verdict-concerns-continues", ms.gate_blocks_write("CONCERNS") is False)
check("verdict-not-assessed-normalized", ms.normalize_verdict("NOT ASSESSED [team size]") == "NOT ASSESSED")
check("index-note-not-assessed",
      "NOT ASSESSED" in ms.index_note_for("NOT ASSESSED", "PR-SCOPE", "team size"),
      ms.index_note_for("NOT ASSESSED", "PR-SCOPE", "team size"))

# --- output paths ---
check("index-path", ms.index_output_path() == "design/gdd/systems-index.md", ms.index_output_path())
check("system-gdd-path", ms.system_gdd_path("Light Core") == os.path.join("design/gdd", "light-core.md"),
      ms.system_gdd_path("Light Core"))

print(f"RESULT {passed}/{total}")
if passed != total:
    sys.exit(1)
