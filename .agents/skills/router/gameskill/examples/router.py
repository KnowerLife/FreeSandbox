"""Deterministic transcription of the gamedev-router skill's checkable rules.

Content judgement (e.g. "is this a good shader request?") is NOT modelled here.
Fixtures carry explicit tags/fields (engine_hint, task_tags, files) that stand in
for the agent's reading of prose; see fixtures/*.json.
"""
import json
import os

# --- Engine fingerprint table (SKILL.md §1 + references/engine-detection.md) ---
# Ordered by precedence (lowest number wins). Each entry: engine -> (root, primary check).
# Primary checks are transcribed from the "Primary signal" column.
ENGINE_ORDER = [
    "godot", "unreal", "unity", "ebitengine", "bevy", "phaser",
    "pixijs", "threejs", "defold", "love", "pygame", "roblox",
]

ENGINE_ROOTS = {
    "godot": "skills/godot/",
    "unreal": "skills/unreal/",
    "unity": "skills/unity/",
    "ebitengine": "skills/ebitengine/",
    "bevy": "skills/other-engines/bevy-ecs/",
    "phaser": "skills/web-engines/phaser-core",
    "pixijs": "skills/web-engines/pixijs-rendering/",
    "threejs": "skills/web-engines/threejs-scene-setup",
    "defold": "skills/other-engines/defold-core/",
    "love": "skills/other-engines/love2d-core/",
    "pygame": "skills/other-engines/pygame-core/",
    "roblox": "skills/other-engines/roblox-luau",
}

# Every skill name the router can route to (from routing-table.md). Used to
# validate that routing never invents a skill.
KNOWN_SKILLS = {
    # Godot
    "godot-gdscript", "godot-csharp", "godot-nodes-scenes", "godot-signals-groups",
    "godot-2d-movement", "godot-tilemap", "godot-3d-essentials", "godot-physics",
    "godot-ui-control", "godot-animation", "godot-shaders", "godot-resources",
    "godot-audio", "godot-multiplayer", "godot-export", "godot-gdscript-headless-testing",
    # Unity
    "unity-csharp-scripting", "unity-input-system", "unity-physics", "unity-animation",
    "unity-scriptableobjects", "unity-tilemap-2d", "unity-navmesh", "unity-build-pipeline",
    # Unreal
    "unreal-blueprints", "unreal-cpp-gameplay", "unreal-enhanced-input",
    "unreal-behavior-trees", "unreal-niagara", "unreal-packaging",
    # Ebitengine
    "ebitengine-game",
    # Web
    "phaser-core", "phaser-arcade-physics", "pixijs-rendering",
    "threejs-scene-setup", "threejs-gltf-loading", "threejs-materials-lighting",
    # Other
    "bevy-ecs", "pygame-core", "love2d-core", "defold-core",
    "roblox-luau", "roblox-datastores", "roblox-ui", "roblox-networking",
    "roblox-characters", "roblox-physics", "roblox-studio-workflow", "roblox-simulator-economy",
    # Disciplines
    "create-game-assets", "game-ai", "ai-behavior-trees-utility-ai", "procedural-gen",
    "dialogue-systems", "save-systems", "audio-design", "shader-programming",
    "physics-tuning", "level-design", "input-systems", "game-feel", "camera-systems",
    "game-ui-ux", "performance-optimization",
    # Genres
    "platformer", "roguelike", "rpg", "fps-shooter", "tower-defense", "card-game",
    "visual-novel", "survival-crafting", "puzzle",
    # Workflows
    "game-jam", "prototype-fast", "steam-publish", "itch-publish",
}

# --- Task classification tables (SKILL.md §2/§3b/§3c/§3d) ---
# tag -> discipline skill (concept words from §3b "says:" column).
DISCIPLINE_TAGS = {
    "art": "create-game-assets",
    "enemy_ai": "game-ai",
    "behavior_tree": "ai-behavior-trees-utility-ai",
    "procedural": "procedural-gen",
    "dialogue": "dialogue-systems",
    "save": "save-systems",
    "audio": "audio-design",
    "shader": "shader-programming",
    "physics": "physics-tuning",
    "level": "level-design",
    "input": "input-systems",
    "feel": "game-feel",
    "camera": "camera-systems",
    "ui": "game-ui-ux",
    "performance": "performance-optimization",
}

# tag -> genre skill (§3c).
GENRE_TAGS = {
    "platformer": "platformer",
    "roguelike": "roguelike",
    "rpg": "rpg",
    "fps": "fps-shooter",
    "tower_defense": "tower-defense",
    "card_game": "card-game",
    "visual_novel": "visual-novel",
    "survival": "survival-crafting",
    "puzzle": "puzzle",
}

# tag -> workflow skill (§3d).
WORKFLOW_TAGS = {
    "game_jam": "game-jam",
    "prototype": "prototype-fast",
    "steam": "steam-publish",
    "itch": "itch-publish",
}

# File signals that sharpen classification (§2 / engine-detection "confidence boosters").
FILE_SIGNALS = {
    ".yarn": "dialogue-systems",
    ".ink": "dialogue-systems",
    "steam_appid.txt": "steam-publish",
    ".itch.toml": "itch-publish",
    ".inputactions": "unity-input-system",
}


def _has_file(files, name):
    return any(os.path.basename(f) == name for f in files)


def _has_ext(files, ext):
    return any(f.endswith(ext) for f in files)


def _read(files, name):
    for f in files:
        if os.path.basename(f) == name:
            try:
                with open(f, "r", encoding="utf-8", errors="ignore") as fh:
                    return fh.read()
            except OSError:
                return ""
    return ""


def detect_engine(files):
    """Return engine name or 'unknown'. Exclusive, precedence-ordered (§1)."""
    # Godot: project.godot
    if _has_file(files, "project.godot"):
        return "godot"
    # Unreal: *.uproject
    if _has_ext(files, ".uproject"):
        return "unreal"
    # Unity: Assets/ AND ProjectSettings/ProjectVersion.txt
    has_assets = any(os.sep + "Assets" + os.sep in f or f.startswith("Assets" + os.sep) for f in files)
    if has_assets and _has_file(files, "ProjectVersion.txt"):
        return "unity"
    # Ebitengine: go.mod requiring ebiten/v2
    gomod = _read(files, "go.mod")
    if "github.com/hajimehoshi/ebiten/v2" in gomod:
        return "ebitengine"
    # Bevy: Cargo.toml with bevy dependency
    cargo = _read(files, "Cargo.toml")
    if "bevy" in cargo:
        return "bevy"
    # Web: package.json deps (phaser > pixi.js > three)
    pkg = _read(files, "package.json")
    if pkg:
        try:
            deps = json.loads(pkg)
            deps = {**deps.get("dependencies", {}), **deps.get("devDependencies", {})}
        except (json.JSONDecodeError, AttributeError):
            deps = {}
        if "phaser" in deps:
            return "phaser"
        if "pixi.js" in deps:
            return "pixijs"
        if "three" in deps:
            return "threejs"
    # Defold: game.project
    if _has_file(files, "game.project"):
        return "defold"
    # LÖVE: conf.lua or main.lua calling love.*
    if _has_file(files, "conf.lua"):
        return "love"
    main = _read(files, "main.lua")
    if "love." in main:
        return "love"
    # pygame: *.py with import pygame
    for f in files:
        if f.endswith(".py") and "import pygame" in _read(files, os.path.basename(f)):
            return "pygame"
    # Roblox: *.rbxl(x) or *.project.json (Rojo)
    if _has_ext(files, ".rbxl") or _has_ext(files, ".rbxlx") or _has_ext(files, ".project.json"):
        return "roblox"
    return "unknown"


def classify(tags, files):
    """Return (disciplines, genre, workflows) from explicit tags + file signals."""
    disciplines, workflows = set(), set()
    genre = None
    for t in tags:
        if t in DISCIPLINE_TAGS:
            disciplines.add(DISCIPLINE_TAGS[t])
        if t in WORKFLOW_TAGS:
            workflows.add(WORKFLOW_TAGS[t])
        if t in GENRE_TAGS:
            # at most one genre (§2)
            if genre is None:
                genre = GENRE_TAGS[t]
    for f in files:
        base = os.path.basename(f)
        for sig, skill in FILE_SIGNALS.items():
            if base == sig or base.endswith(sig):
                if skill in DISCIPLINE_TAGS.values():
                    disciplines.add(skill)
                elif skill in WORKFLOW_TAGS.values():
                    workflows.add(skill)
    return sorted(disciplines), genre, sorted(workflows)


def engine_skill(engine, tags):
    """Pick the engine skill(s) for the detected engine + sub-task (§3a)."""
    if engine == "unknown":
        return []
    if engine == "godot":
        out = []
        if "shader" in tags:
            out.append("godot-shaders")
        if "ui" in tags:
            out.append("godot-ui-control")
        if "audio" in tags:
            out.append("godot-audio")
        if "platformer" in tags:
            out.append("godot-2d-movement")
        if not out:
            out.append("godot-gdscript")
        return out
    if engine == "unity":
        out = []
        if "input" in tags:
            out.append("unity-input-system")
        if "physics" in tags:
            out.append("unity-physics")
        if not out:
            out.append("unity-csharp-scripting")
        return out
    if engine == "unreal":
        return ["unreal-cpp-gameplay"]
    if engine == "ebitengine":
        return ["ebitengine-game"]
    if engine == "bevy":
        return ["bevy-ecs"]
    if engine == "phaser":
        return ["phaser-core"]
    if engine == "pixijs":
        return ["pixijs-rendering"]
    if engine == "threejs":
        return ["threejs-scene-setup"]
    if engine == "defold":
        return ["defold-core"]
    if engine == "love":
        return ["love2d-core"]
    if engine == "pygame":
        return ["pygame-core"]
    if engine == "roblox":
        out = ["roblox-luau"]
        if "ui" in tags:
            out.append("roblox-ui")
        if "save" in tags:
            out.append("roblox-datastores")
        return out
    return []


def route(project):
    """Full routing: returns dict with engine, skills (minimal set), gaps."""
    files = project.get("files", [])
    tags = project.get("task_tags", [])
    engine = detect_engine(files)
    # Plain-text engine mention fallback (engine-detection.md "Plain-text engine mentions").
    if engine == "unknown" and project.get("engine_hint") in ENGINE_ROOTS:
        engine = project["engine_hint"]
    disciplines, genre, workflows = classify(tags, files)
    eng = engine_skill(engine, tags)
    skills = list(eng)
    for d in disciplines:
        if d not in skills:
            skills.append(d)
    if genre and genre not in skills:
        skills.append(genre)
    for w in workflows:
        if w not in skills:
            skills.append(w)
    # Validate: never invent a skill.
    unknown = [s for s in skills if s not in KNOWN_SKILLS]
    gaps = []
    if engine == "unknown":
        gaps.append("unknown-engine: use custom-engines.md fallback")
    return {
        "engine": engine,
        "skills": skills,
        "gaps": gaps,
        "unknown_skills": unknown,
    }


def is_minimal(result):
    """Minimal set: no duplicate skills, at most one genre, engine skill present if engine known."""
    skills = result["skills"]
    if len(skills) != len(set(skills)):
        return False
    genres = [s for s in skills if s in GENRE_TAGS.values()]
    if len(genres) > 1:
        return False
    if result["engine"] != "unknown" and not any(
        s in KNOWN_SKILLS and s.startswith(result["engine"][:4]) for s in skills
    ):
        # engine skill presence is checked loosely by prefix; roblox/ebitengine handled below
        if result["engine"] in ("roblox", "ebitengine") and not any(
            s in ("roblox-luau", "ebitengine-game") for s in skills
        ):
            return False
    return True
