#!/usr/bin/env python3
"""Check the decision rules encoded in the team-audio SKILL.md by parsing it.

Stdlib only. Run: python3 tests/rules.py
"""
import os
import re
import sys

EX = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.normpath(os.path.join(EX, "..", ".."))
SKILL = os.path.join(ROOT, "SKILL.md")
if not os.path.exists(SKILL):
    SKILL = os.path.join(ROOT, "upstream", "SKILL.md")


def read_skill():
    with open(SKILL, "r", encoding="utf-8") as f:
        return f.read()


def _backticks(segment):
    return re.findall(r"`([^`]+)`", segment)


def parse_team_sizes(text):
    """Return cumulative dict size -> set(agents) parsed from the skill text."""
    individual = set()
    small = set()
    studio = set()

    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("- **`individual`**"):
            after = stripped.split(":", 1)[1] if ":" in stripped else ""
            # agents in backticks after the colon up to " only"
            cut = after.split(" only", 1)[0]
            individual.update(_backticks(cut))
        elif stripped.startswith("- **`small`**"):
            after = stripped.split(":", 1)[1] if ":" in stripped else ""
            small.update(_backticks(after))
        elif stripped.startswith("- **`studio`**"):
            after = stripped.split(":", 1)[1] if ":" in stripped else ""
            studio.update(_backticks(after))
            if "the primary engine specialist" in after:
                studio.add("engine-specialist")

    small = individual | small
    studio = small | studio
    return {"individual": individual, "small": small, "studio": studio}


def parse_paths(text):
    """Return dict agent -> path template from table rows with production/audio/ paths."""
    paths = {}
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped.startswith("|"):
            continue
        cells = [c.strip() for c in stripped.strip("|").split("|")]
        if len(cells) < 2:
            continue
        first = cells[0]
        m = re.search(r"`(production/audio/[^`]+)`", cells[1])
        if not m:
            continue
        path = m.group(1)
        # first cell looks like "<step> <agent>"
        parts = first.split()
        if not parts:
            continue
        agent = " ".join(parts[1:])  # drop the step number: "3 engine specialist"
        if agent == "engine specialist":
            agent = "engine-specialist"
        paths[agent] = path
    return paths


def slug(feature):
    return feature.lower().replace(" ", "-")


def active_artifacts(size, feature):
    text = read_skill()
    sizes = parse_team_sizes(text)
    paths = parse_paths(text)
    active = sizes.get(size, set())
    out = []
    for agent in sorted(active):
        key = agent
        if key not in paths and key == "engine-specialist":
            key = "engine specialist"
        if key in paths:
            out.append(paths[key].replace("[feature]", slug(feature)))
    return out


def verdict(engine_configured, blocking_unresolved):
    if blocking_unresolved:
        return "BLOCKED"
    if not engine_configured:
        text = read_skill()
        m = re.search(
            r"Verdict: \*\*(COMPLETE — engine validation NOT ASSESSED[^*]*)\*\*", text
        )
        if m:
            return m.group(1).strip()
        return "COMPLETE — engine validation NOT ASSESSED"
    return "COMPLETE"


def _check(name, cond, detail=""):
    if cond:
        print("PASS " + name)
        return True
    print("FAIL " + name + (": " + detail if detail else ""))
    return False


def main():
    text = read_skill()
    sizes = parse_team_sizes(text)
    results = []

    # a
    results.append(
        _check(
            "individual runs the sound-designer only",
            sizes["individual"] == {"sound-designer"},
            repr(sizes["individual"]),
        )
    )

    # b
    results.append(
        _check(
            "small adds audio-director, technical-artist, gameplay-programmer",
            {"audio-director", "technical-artist", "gameplay-programmer"}
            <= sizes["small"],
            repr(sizes["small"]),
        )
    )

    # c
    results.append(
        _check(
            "studio adds accessibility-specialist and the engine specialist",
            sizes["studio"]
            == sizes["small"] | {"accessibility-specialist", "engine-specialist"},
            repr(sizes["studio"]),
        )
    )

    # d
    results.append(
        _check(
            "feature slug",
            slug("Boss Encounter") == "boss-encounter"
            and "`boss encounter` → `boss-encounter`" in text,
            "slug or arrow text missing",
        )
    )

    # e
    studio_arts = active_artifacts("studio", "forest biome")
    expected_e = {
        "production/audio/forest-biome/direction.md",
        "production/audio/forest-biome/sfx-spec.md",
        "production/audio/forest-biome/accessibility.md",
        "production/audio/forest-biome/integration-plan.md",
        "production/audio/forest-biome/engine-notes.md",
    }
    results.append(
        _check(
            "one artifact per agent, no shared files",
            len(studio_arts) == 5
            and len(set(studio_arts)) == 5
            and set(studio_arts) == expected_e
            and all(p.startswith("production/audio/forest-biome/") for p in studio_arts),
            repr(studio_arts),
        )
    )

    # f
    results.append(
        _check(
            "individual writes only the sfx spec",
            active_artifacts("individual", "combat")
            == ["production/audio/combat/sfx-spec.md"],
            repr(active_artifacts("individual", "combat")),
        )
    )

    # g
    v = verdict(False, False)
    results.append(
        _check(
            "no engine never gives a plain COMPLETE",
            v != "COMPLETE"
            and v.startswith("COMPLETE — engine validation NOT ASSESSED")
            and "Engine validation: NOT ASSESSED" in text,
            repr(v),
        )
    )

    # h
    results.append(
        _check(
            "an unresolved audio-only critical event blocks",
            verdict(True, True) == "BLOCKED"
            and (
                "labelled\n**BLOCKING**" in text
                or re.search(r"labelled\s+\*\*BLOCKING\*\*", text) is not None
            ),
            "blocking rule missing",
        )
    )

    # i
    results.append(
        _check(
            "no argument prints usage and spawns nothing",
            "If no argument is provided, output usage guidance and exit without spawning any agents"
            in text
            and "Usage: `/team-audio" in text,
            "usage guidance missing",
        )
    )

    # j
    results.append(
        _check(
            "the final design doc is saved only after asking",
            re.search(
                r"May I write the\s+audio design to `design/audio/audio-\[feature\]\.md`",
                text,
            )
            is not None,
            "ask-before-write text missing",
        )
    )

    # k
    results.append(
        _check(
            "design/ is outside the bounded write exception",
            re.search(
                r"`design/` is\s+NOT one of the three directories", text
            )
            is not None,
            "design/ exception text missing",
        )
    )

    # l
    sample_path = os.path.join(EX, "sample-audio-design.md")
    ok_l = True
    detail_l = ""
    try:
        with open(sample_path, "r", encoding="utf-8") as f:
            sample = f.read()
    except OSError as e:
        ok_l = False
        detail_l = "cannot read sample: %s" % e
        sample = ""

    if ok_l:
        for heading in (
            "## Active set",
            "## Audio events",
            "## Accessibility",
            "## Integration plan",
            "## Open questions",
        ):
            if heading not in sample:
                ok_l = False
                detail_l = "missing heading " + heading
                break
    if ok_l:
        if re.search(
            r"^Verdict: \*\*COMPLETE — engine validation NOT ASSESSED",
            sample,
            re.MULTILINE,
        ) is None:
            ok_l = False
            detail_l = "missing verdict line"
    if ok_l:
        # parse the audio events table
        lines = sample.splitlines()
        in_events = False
        header = None
        for line in lines:
            if line.strip() == "## Audio events":
                in_events = True
                continue
            if in_events and line.startswith("## "):
                break
            if not in_events:
                continue
            stripped = line.strip()
            if not stripped.startswith("|"):
                continue
            cells = [c.strip() for c in stripped.strip("|").split("|")]
            if header is None:
                header = cells
                continue
            if all(re.fullmatch(r":?-+:?", c) for c in cells if c):
                continue
            if "Gameplay-critical" not in header or "Visual cue" not in header:
                ok_l = False
                detail_l = "table missing required columns"
                break
            gi = header.index("Gameplay-critical")
            vi = header.index("Visual cue")
            if gi < len(cells) and cells[gi].lower() == "yes":
                if vi >= len(cells) or not cells[vi]:
                    ok_l = False
                    detail_l = "gameplay-critical event without visual cue: " + cells[0]
                    break
    results.append(_check("sample design document", ok_l, detail_l))

    passed = sum(1 for r in results if r)
    total = len(results)
    print("RESULT %d/%d" % (passed, total))
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
