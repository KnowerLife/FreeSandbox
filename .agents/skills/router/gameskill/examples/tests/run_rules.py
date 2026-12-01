import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLES = os.path.dirname(HERE)
sys.path.insert(0, EXAMPLES)

import router  # noqa: E402

FIX = os.path.join(EXAMPLES, "fixtures")


def load(name):
    with open(os.path.join(FIX, name), "r", encoding="utf-8") as fh:
        return json.load(fh)


def run():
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

    # §1 engine detection
    g = load("lantern_moth_godot.json")
    r = router.route(g)
    check("detect_godot_project_godot", r["engine"] == "godot", r["engine"])

    u = load("lantern_moth_unity_input.json")
    ru = router.route(u)
    check("detect_unity_assets_and_version", ru["engine"] == "unity", ru["engine"])

    unk = load("lantern_moth_unknown.json")
    runk = router.route(unk)
    check("unknown_engine_fallback", runk["engine"] == "unknown", runk["engine"])
    check("unknown_engine_gap_stated", any("custom-engines" in g for g in runk["gaps"]), runk["gaps"])

    # §1 precedence: project.godot beats a stray .csproj
    files = ["project.godot", "Game.csproj"]
    check("precedence_godot_over_csproj", router.detect_engine(files) == "godot")

    # §1 exclusive: Unity needs both Assets/ and ProjectVersion.txt
    check("unity_needs_both_signals",
          router.detect_engine(["Assets/Player.cs"]) == "unknown")

    # §1 web deps
    pkg = json.dumps({"dependencies": {"phaser": "3.0.0"}})
    tmp = os.path.join(FIX, "_tmp_pkg")
    os.makedirs(tmp, exist_ok=True)
    with open(os.path.join(tmp, "package.json"), "w") as fh:
        fh.write(pkg)
    check("detect_phaser_dep", router.detect_engine([os.path.join(tmp, "package.json")]) == "phaser")

    # §1 LÖVE vs Defold: game.project wins
    tmp2 = os.path.join(FIX, "_tmp_love")
    os.makedirs(tmp2, exist_ok=True)
    with open(os.path.join(tmp2, "game.project"), "w") as fh:
        fh.write("")
    with open(os.path.join(tmp2, "main.lua"), "w") as fh:
        fh.write("function love.draw() end\n")
    check("defold_beats_love_main_lua",
          router.detect_engine([os.path.join(tmp2, "game.project"),
                                os.path.join(tmp2, "main.lua")]) == "defold")

    # §3a engine skill chosen
    check("godot_shader_skill", "godot-shaders" in r["skills"], r["skills"])
    check("unity_input_skill", "unity-input-system" in ru["skills"], ru["skills"])

    # §3b discipline added with engine skill
    check("shader_discipline_added", "shader-programming" in r["skills"], r["skills"])

    # §3c genre composed
    check("platformer_genre_added", "platformer" in r["skills"], r["skills"])

    # §2 at most one genre
    bad = load("bad_multi_genre.json")
    rb = router.route(bad)
    genres = [s for s in rb["skills"] if s in router.GENRE_TAGS.values()]
    check("at_most_one_genre", len(genres) <= 1, genres)

    # §3d workflow via file signal
    tmp3 = os.path.join(FIX, "_tmp_steam")
    os.makedirs(tmp3, exist_ok=True)
    with open(os.path.join(tmp3, "steam_appid.txt"), "w") as fh:
        fh.write("480")
    proj = {"files": [os.path.join(tmp3, "steam_appid.txt")], "task_tags": []}
    rw = router.route(proj)
    check("steam_appid_workflow", "steam-publish" in rw["skills"], rw["skills"])

    # §3 minimal set: no duplicates
    check("minimal_no_duplicates", router.is_minimal(r), r["skills"])

    # §3 every routed skill is real
    check("all_skills_known", not r["unknown_skills"], r["unknown_skills"])
    check("unity_skills_known", not ru["unknown_skills"], ru["unknown_skills"])

    # §1 invented engine hint is not adopted
    bi = load("bad_invented_engine.json")
    rbi = router.route(bi)
    check("invented_engine_hint_ignored", rbi["engine"] == "godot", rbi["engine"])

    # §1 plain-text engine mention fallback
    proj2 = {"files": [], "task_tags": [], "engine_hint": "bevy"}
    check("engine_hint_fallback", router.route(proj2)["engine"] == "bevy")

    # §3a roblox composes focused skills
    proj3 = {"files": ["place.rbxlx"], "task_tags": ["ui", "save"]}
    r3 = router.route(proj3)
    check("roblox_ui_and_datastores",
          "roblox-ui" in r3["skills"] and "roblox-datastores" in r3["skills"], r3["skills"])

    # §3 minimal set holds for all good fixtures
    ok = all(router.is_minimal(router.route(load(n))) for n in
             ("lantern_moth_godot.json", "lantern_moth_unity_input.json"))
    check("minimal_set_all_good", ok)

    print(f"RESULT {passed}/{total}")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    run()
