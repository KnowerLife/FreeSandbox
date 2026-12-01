#!/usr/bin/env python3
"""Tests for the dialogue-systems skill runner, loading code from references/runner.md."""

import ast
import copy
import json
import os
import re
import sys

EX = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.normpath(os.path.join(EX, os.pardir, os.pardir))
if os.path.exists(os.path.join(ROOT, "SKILL.md")):
    SKILL_DIR = ROOT
else:
    SKILL_DIR = os.path.join(ROOT, "upstream")

RUNNER_MD = os.path.join(SKILL_DIR, "references", "runner.md")
DIALOGUE_DIR = os.path.join(EX, "dialogue")

results = []


def check(name, fn):
    try:
        fn()
        results.append((name, True, ""))
        print(f"PASS {name}")
    except Exception as exc:  # noqa: BLE001
        results.append((name, False, str(exc)))
        print(f"FAIL {name}: {exc}")


def load_runner_code():
    with open(RUNNER_MD, "r", encoding="utf-8") as fh:
        md = fh.read()
    blocks = re.findall(r"```python\s*\n(.*?)```", md, re.DOTALL)
    if not blocks:
        raise RuntimeError("no python code blocks found in runner.md")
    ns = {}
    for block in blocks:
        exec(compile(block, "<runner.md>", "exec"), ns)  # noqa: S102
    return ns, blocks


NS, BLOCKS = load_runner_code()
evaluate = NS["evaluate"]
DialogueRunner = NS["DialogueRunner"]
make_localizer = NS["make_localizer"]


def load_json(name):
    with open(os.path.join(DIALOGUE_DIR, name), "r", encoding="utf-8") as fh:
        return json.load(fh)


FERRY = load_json("ferry.json")
EN = load_json("strings.en.json")
ZH = load_json("strings.zh.json")
BROKEN = load_json("broken.json")


class RecordingUI:
    def __init__(self):
        self.events = []
        self.choices = []
        self.cont = None
        self.closed = False

    def show_line(self, speaker, text):
        self.events.append(("line", speaker, text))
        self.choices = []
        self.cont = None

    def show_choices(self, choices):
        self.choices = list(choices)
        self.events.append(("choices", [c["text"] for c in choices]))
        self.cont = None

    def show_continue(self, callback):
        self.cont = callback
        self.events.append(("continue",))
        self.choices = []

    def close(self):
        self.events.append(("close",))
        self.closed = True


def make_localizer_for(locale):
    return make_localizer({"en": EN, "zh": ZH}, locale, fallback="en")


def play(graph, picks, locale="en"):
    g = copy.deepcopy(graph)
    ui = RecordingUI()
    runner = DialogueRunner(g, ui, make_localizer_for(locale))
    runner.start()
    picks = list(picks)
    steps = 0
    while not ui.closed and steps < 100:
        steps += 1
        if ui.cont is not None:
            cb = ui.cont
            ui.cont = None
            cb()
            continue
        if ui.choices:
            if not picks:
                raise AssertionError(f"no picks left; shown: {[c['text'] for c in ui.choices]}")
            key = picks.pop(0)
            matching = [c for c in ui.choices if c["text"] == key]
            if not matching:
                raise AssertionError(
                    f"pick {key!r} not among shown choices: {[c['text'] for c in ui.choices]}"
                )
            ui.choices = []
            runner.choose(matching[0])
            continue
        raise AssertionError("runner stalled without choices, continue, or close")
    if not ui.closed:
        raise AssertionError("runner did not close within 100 steps")
    return runner, ui


def line_texts(ui):
    return [text for kind, *rest in ui.events if kind == "line" for text in [rest[-1]]]


def check_code_blocks():
    assert BLOCKS, "no code blocks"
    for name in ("evaluate", "DialogueRunner", "make_localizer"):
        assert name in NS, f"missing {name}"


def check_evaluate_basics():
    assert evaluate("gold >= 50", {"gold": 60}) is True
    assert evaluate("gold - 50", {"gold": 60}) == 10
    assert evaluate("rep > -5", {"rep": 0}) is True
    assert evaluate("", {}) is True
    assert evaluate(None, {}) is True
    assert evaluate("not a and b", {"a": False, "b": True}) is True
    assert evaluate("mood == 'angry'", {"mood": "angry"}) is True


def check_sandbox():
    for expr in ("__import__('os').system('echo hi')", "open('x')", "(1).__class__"):
        try:
            evaluate(expr, {})
        except Exception:  # noqa: BLE001
            pass
        else:
            raise AssertionError(f"sandbox allowed: {expr}")


def check_typo():
    try:
        evaluate("gld > 1", {"gold": 1})
    except KeyError:
        pass
    else:
        raise AssertionError("typo did not raise KeyError")


def check_paid_path():
    runner, ui = play(FERRY, ["OPT_PAY", "OPT_NOD"])
    assert runner.vars["gold"] == 20, runner.vars
    assert runner.vars["crossed"] is True
    assert runner.vars["met_oren"] is True
    assert ui.events[-1] == ("close",)
    expected = [EN["DLG_OREN_GREET"], EN["DLG_OREN_PAID"], EN["DLG_CROSSING"]]
    assert line_texts(ui) == expected, line_texts(ui)


def check_condition_hides_choice():
    g = copy.deepcopy(FERRY)
    g["vars"]["gold"] = 10
    runner, ui = play(g, ["OPT_LEAVE"])
    first_choices = next(ev[1] for ev in ui.events if ev[0] == "choices")
    assert "OPT_PAY" not in first_choices, first_choices


def check_revisit_safe():
    runner, ui = play(FERRY, ["OPT_ASK_RIVER", "OPT_ASK_RIVER", "OPT_PAY", "OPT_THANK"])
    assert runner.vars["gold"] == 20, runner.vars
    assert runner.vars["oren_trust"] == 2, runner.vars
    assert EN["DLG_OREN_WARM"] in line_texts(ui), line_texts(ui)
    assert ui.closed


def check_help_path():
    runner, ui = play(FERRY, ["OPT_HELP", "OPT_HELP_YES", "OPT_THANK"])
    assert runner.vars["oren_trust"] == 2, runner.vars
    assert runner.vars["gold"] == 60, runner.vars
    crossing_choices = [
        ev[1] for ev in ui.events if ev[0] == "choices" and "OPT_THANK" in ev[1]
    ]
    assert crossing_choices, "OPT_THANK never shown"


def check_help_no_loop():
    runner, ui = play(FERRY, ["OPT_HELP", "OPT_HELP_NO", "OPT_LEAVE"])
    assert line_texts(ui).count(EN["DLG_OREN_GREET"]) == 2, line_texts(ui)
    assert ui.closed
    assert runner.vars["gold"] == 60


def check_snapshot_set():
    runner = DialogueRunner(copy.deepcopy(FERRY), RecordingUI(), make_localizer_for("en"))
    runner.vars = {"a": 1, "b": 2}
    runner._apply_set({"a": "b", "b": "a"})
    assert runner.vars == {"a": 2, "b": 1}, runner.vars


def check_zh():
    runner, ui = play(FERRY, ["OPT_PAY", "OPT_NOD"], locale="zh")
    assert line_texts(ui)[0] == ZH["DLG_OREN_GREET"], line_texts(ui)


def check_fallback():
    runner, ui = play(
        FERRY, ["OPT_ASK_RIVER", "OPT_ASK_RIVER", "OPT_PAY", "OPT_THANK"], locale="zh"
    )
    assert EN["DLG_OREN_WARM"] in line_texts(ui), line_texts(ui)
    loc = make_localizer_for("zh")
    assert loc("NOPE") == "<MISSING:NOPE>"


def check_termination():
    """Replay every choice sequence up to MAX_DEPTH picks from a fresh runner.

    A sequence must either close within 30 steps or still be offering choices
    when the depth cap is hit (the river -> greet loop is endless by design);
    a stall (no choices, no continue, no close) fails the check.
    """
    MAX_DEPTH = 8
    closed_paths, open_paths = [], 0
    stack = [[]]
    while stack:
        picks = stack.pop()
        g = copy.deepcopy(FERRY)
        ui = RecordingUI()
        runner = DialogueRunner(g, ui, make_localizer_for("en"))
        runner.start()
        queue = list(picks)
        steps = 0
        while not ui.closed and steps < 30:
            steps += 1
            if ui.cont is not None:
                cb, ui.cont = ui.cont, None
                cb()
                continue
            if ui.choices:
                if queue:
                    key = queue.pop(0)
                    choice = next(c for c in ui.choices if c["text"] == key)
                    ui.choices = []
                    runner.choose(choice)
                    continue
                if len(picks) >= MAX_DEPTH:
                    open_paths += 1
                else:
                    for c in ui.choices:
                        stack.append(picks + [c["text"]])
                break
            raise AssertionError(f"stalled after {picks}")
        else:
            if not ui.closed:
                raise AssertionError(f"path did not close in 30 steps: {picks}")
        if ui.closed:
            closed_paths.append(tuple(picks))
    assert len(closed_paths) >= 6, f"only {len(closed_paths)} closed paths"
    print(f"  {len(closed_paths)} distinct paths reach the end; {open_paths} still looping at depth {MAX_DEPTH}")

def validate(graph):
    problems = []
    nodes = graph.get("nodes", {})
    start = graph.get("start")
    declared = set(graph.get("vars", {}))

    if start not in nodes:
        problems.append(f"start node {start!r} missing")

    for nid, node in nodes.items():
        if "choices" in node:
            for choice in node["choices"]:
                to = choice.get("to")
                if to and to not in nodes:
                    problems.append(f"node {nid!r} choice points to missing node {to!r}")
                cond = choice.get("if")
                if cond:
                    try:
                        tree = ast.parse(cond, mode="eval")
                    except SyntaxError as exc:
                        problems.append(f"node {nid!r} bad condition {cond!r}: {exc}")
                        continue
                    for sub in ast.walk(tree):
                        if isinstance(sub, ast.Name) and sub.id not in declared:
                            problems.append(
                                f"node {nid!r} condition uses undeclared variable {sub.id!r}"
                            )
        if "next" in node and node["next"] not in nodes:
            problems.append(f"node {nid!r} next points to missing node {node['next']!r}")
        if not node.get("end") and "choices" not in node and "next" not in node:
            problems.append(f"node {nid!r} has no choices, next, or end")

    reachable = set()
    stack = [start] if start in nodes else []
    while stack:
        nid = stack.pop()
        if nid in reachable:
            continue
        reachable.add(nid)
        node = nodes[nid]
        for choice in node.get("choices", []):
            if choice.get("to") in nodes:
                stack.append(choice["to"])
        if "next" in node and node["next"] in nodes:
            stack.append(node["next"])

    for nid in nodes:
        if nid not in reachable:
            problems.append(f"orphan node {nid!r} unreachable from start")

    return problems


def check_validator():
    assert validate(FERRY) == [], validate(FERRY)
    problems = validate(BROKEN)
    joined = " ".join(problems)
    for needle in ("nowhere", "stuck", "keys", "orphan"):
        assert needle in joined, f"missing {needle!r} in {problems}"


def check_string_keys():
    used = set()
    for node in FERRY["nodes"].values():
        if "line" in node:
            used.add(node["line"])
        for choice in node.get("choices", []):
            used.add(choice["text"])
    missing_en = used - set(EN)
    assert not missing_en, f"missing from en: {missing_en}"
    missing_zh = used - set(ZH)
    assert missing_zh == {"DLG_OREN_WARM"}, missing_zh


if __name__ == "__main__":
    check("code blocks loaded", check_code_blocks)
    check("evaluate basics", check_evaluate_basics)
    check("sandbox blocks dangerous calls", check_sandbox)
    check("typo surfaces KeyError", check_typo)
    check("paid path", check_paid_path)
    check("condition hides choice", check_condition_hides_choice)
    check("revisit-safe greet", check_revisit_safe)
    check("help path", check_help_path)
    check("help-no loops back", check_help_no_loop)
    check("simultaneous set snapshot", check_snapshot_set)
    check("zh localization", check_zh)
    check("fallback to en", check_fallback)
    check("all branches terminate", check_termination)
    check("validator", check_validator)
    check("string key coverage", check_string_keys)

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print(f"RESULT {passed}/{total}")
    sys.exit(0 if passed == total else 1)
