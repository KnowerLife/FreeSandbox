---
name: godot-one-mechanic
description: Build a Godot 4 game the way that survives agents - a reference folder and a style-prompt JSON first, then a grey box, then exactly one mechanic per prompt, each in its own script with its own headless playtest, and every earlier playtest re-run before the next mechanic starts. Ships templates (style.json, MECHANICS.md, a mechanic script), checkers for the reference folder and the project layout, and a tested 2D example (run and jump, then glide across a gap) whose playtests catch a broken mechanic. Use when starting a Godot game with an agent, when a "make the whole game" prompt produced a mess, when adding a mechanic broke another, or when the user has a folder of reference images and wants a world built from it.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **godot-one-mechanic 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/godot-one-mechanic/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **godot-one-mechanic 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Godot, one mechanic at a time

中文说明见 `SKILL.zh.md`. Module: **Gameplay mechanics** · Tier: **Starter** · GameSkill original (MIT).

Asking an agent for a whole game in one prompt gives a game where nothing quite works and nobody can tell why.
Asking for one mechanic at a time, in grey boxes, with a playtest that proves it, gives a game you can keep
building. Art comes last, from a reference folder the user curated and a style JSON that says what to take from it.

![grey box, glide across the gap](shots/glide.png)

## The loop
1. **Reference folder first** (`refs/`). The user drops in images; you write `refs/style.json` from `templates/style.json`: world, camera, palette, shapes, light, mood, and for every image what to **take** and what to **ignore**, plus a `never` list. Run `python3 tools/check_refs.py refs`. Describe a look; never "in the style of" a game or artist.
2. **Grey box** (row 0 of `MECHANICS.md`). Flat boxes only, sized for the first mechanics: the gap, the step, the arena. Write the sizes down as constants; the playtests use them.
3. **One mechanic per prompt.** A new file in `mechanics/` from `templates/mechanic.gd`, with an `enabled` switch, its numbers as exported variables, and a `mechanic_step(player, delta)`. The player script only calls the mechanics in order and moves once.
4. **Its playtest, in the same prompt.** A `group_<name>` in `tests/playtest.gd` that drives input headless and checks the numbers that make the mechanic matter (how far, how high, how fast) **and why it exists** (the gap cannot be crossed without it).
5. **Re-run everything.** All earlier groups run again with the new mechanic switched on. Only when all pass do you add a row to `MECHANICS.md` and start the next mechanic.
6. **Art after the mechanics hold.** Replace grey boxes using `refs/style.json`; the playtests keep running.

Prompt shape for step 3, one per message: *"Add mechanic N: <name>. One script in mechanics/. Numbers: <...>. Playtests: <what it must do>, <why it is needed>. Do not change other mechanics. Run all playtests."*

## Run the example
```bash
cd example/project
godot --headless --import --path .
godot --headless --path . -s res://tests/playtest.gd            # 14 playtests in 3 groups
python3 ../../tools/check_project.py . ../MECHANICS.md          # layout rules
python3 ../../tools/check_refs.py ../refs                       # reference folder rules
GODOT=godot python3 ../../test/run_tests.py --shot ../../shots/glide.png   # all of it, plus two broken mechanics
```
*Cliff Glider*: mechanic 1 runs and jumps (220 px/s, apex 77 px at 60 Hz, coyote time); mechanic 2 glides (hold jump
while falling, fall capped at 90 px/s). The 300 px gap is wider than the best plain jump (playtest
`gap_needs_glide`) and narrower than a glide (`glide_crosses_gap`).

## Why the re-run matters
The test makes a glide that also caps the **rise**. Group 2 fails, but its failures point at the glide
(it no longer crosses the gap). Group 1 on its own, as it was before the glide existed, still passes. Only group 1
re-run with the glide on shows the real damage: the plain jump got lower and no longer clears the step. That is the
kind of bug a one-shot game hides.

## Checks before you call a mechanic done
- `check_refs.py` and `check_project.py` pass.
- Its playtest group passes and states both what it does and why it is needed.
- Every earlier group passes again with it switched on.
- Its numbers are exported and written in `MECHANICS.md`.
- No mechanic reads another mechanic's variables; the player script has no rules.
