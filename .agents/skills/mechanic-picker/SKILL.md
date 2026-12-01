---
name: mechanic-picker
description: Pick 2 or 3 game mechanics that work together before building anything, then write a one-page build brief and prove the pair makes a game with a quick bot playtest. Ships 24 mechanic cards (verb, loop, input, days, what each gives and needs, clashes, one playtest question), a deterministic picker that scores combinations against the brief's input, days and wanted feel, a one-page brief lint, and a worked example (Lantern Ferry) whose grey box is checked by bots for a skill gap and no single dominant strategy. Use when the user has a game idea but no mechanics yet, asks which mechanics to combine, wants a small scoped game for a jam or a weekend, or keeps adding features and the game is getting bigger, not better.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **mechanic-picker 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/mechanic-picker/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **mechanic-picker 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Mechanic picker

中文说明见 `SKILL.zh.md`. Module: **Mechanics** · Tier: **Starter** · GameSkill original (MIT).

Most small games that fail had too many mechanics, not too few. This skill makes the agent pick **two, at most
three**, mechanics that need each other, write them on one page with one playtest question each, and build them
one at a time. It is the step before a build skill such as `godot-one-mechanic`.

## Workflow
1. **Write the brief as JSON** with the user (`example/brief.json` is a template): a title and one-line pitch,
   `input` (`keys`, `pad`, `pointer` or `touch`), `days` (build budget), `minutes` (one session), `want` (the feel:
   tags such as `risk`, `pressure`, `choice`, `movement`, `timing`, `space`, `build`, `route`, `combine`),
   optional `keep` (a mechanic the user already decided on), `avoid`, and `count` (2 or 3).
2. **Pick:** `node tools/pick.mjs brief.json` prints the one-page brief; `--json` shows the top three combinations
   and why each scored. Show the user the top pick and the two alternatives; let them choose.
3. **Lint the page:** `node tools/check-brief.mjs brief.md` must PASS (2-3 mechanics, a grey-box step and one build
   step per mechanic, a playtest question per mechanic, under 60 lines, no "remake of" another game).
4. **Build in that order:** grey box first, then one mechanic per prompt with a playtest after each.
5. **Bot playtest when the rules are simple enough** (see the example): a random player, a few fixed strategies
   and a best-plan search. Healthy signs: the best plan beats random clearly (30%+), no fixed strategy wins every
   level, and removing either mechanic removes the decision. If one strategy always wins, tune numbers before art.

## How the picker scores
Every card lists what it **gives** (tags) and what it **wants** from a partner. A combination scores +2 for each
wanted tag it gives, +1 for each tag one card wants and another gives, and loses points when two cards give the
same things. It is rejected if it breaks the input, the day budget, a clash (e.g. glide + grapple) or `avoid`, or
if a card neither gives a wanted tag nor feeds a partner. Ties go to the cheaper set. Same brief, same answer.

## Files
- `cards/mechanics.json`: 24 cards in English and Chinese. Add your own cards in the same shape.
- `tools/pick.mjs`, `tools/check-brief.mjs`: Node 18+, no packages.
- `example/brief.json` → `example/brief.md`: Lantern Ferry keeps *carry weight* and gets *closing window*.
- `example/proto/`: the grey box (`ferry.js` rules, `index.html` canvas replay of the best plan). The first numbers
  were caught by the bot playtest (carrying the full load was always right), then tuned.
- `test/run.mjs`: 18 checks (cards, 300 random briefs, lint, bot playtest, the grey box in headless Chrome).

## Do not
- Pick four mechanics because they all sound fun. Cut to the two that need each other.
- Name an existing game as the target. Describe a genre and the verbs instead.
- Add art before the playtest questions have good answers.
