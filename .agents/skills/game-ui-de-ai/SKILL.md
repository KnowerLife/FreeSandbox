---
name: game-ui-de-ai
description: Make a game's menus and HUD stop looking AI-generated - no purple-blue gradients, glass panels, neon glows, emoji icons, one giant rounded card, centred everything, identical buttons or "embark on an epic journey" copy - and give them a look that belongs to the game, with one primary action, real words, tabular numbers, readable contrast and visible keyboard focus. Ships a 12-rule lint that measures computed styles in headless Chrome (any framework), a before/after pause menu, and a mutation test proving each rule can fail. Use when the user says their game UI looks generic, AI-made, like a SaaS dashboard or "slop", before shipping menus, or when reviewing UI an agent wrote.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **game-ui-de-ai 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/game-ui-de-ai/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **game-ui-de-ai 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# De-AI game UI

中文说明见 `SKILL.zh.md`. Module: **UI** · Tier: **Starter** · GameSkill original (MIT).

An agent left alone draws the same screen for every game: a purple-to-cyan gradient, frosted-glass cards with a
24 px radius, a neon glow on the title, an emoji on every line, four identical gradient pills, everything centred,
and copy about an epic journey. None of it says anything about *this* game. This skill removes the tells and
replaces them with choices that come from the game's world, then checks the result with a lint, not a vibe.

![before and after](shots/before-after.png)

## Rules (each one is a lint check)
| Rule | Fails when | Do instead |
|---|---|---|
| no-gradient-panels | more than one element has a gradient background | Flat colours from the world's palette; the game behind the menu can be the one gradient |
| no-glass | any `backdrop-filter` | A solid panel with a material: paper, wood, metal, a screen |
| no-glow | a shadow or text-shadow blurred 12 px or more | A hard offset shadow, an outline, or nothing |
| no-emoji-icons | emoji in visible text | Drawn icons in the game's style, swatches, or just words |
| two-or-three-typefaces | one face for everything, or more than three | A display face for titles, a text face, optionally a mono face for numbers |
| no-cliche-copy | "embark", "unleash", "epic journey", "immersive", "seamless"... | Plain verbs from the game: *Back to the boat*, *Open the ledger* |
| not-everything-centred | more than 60% of text blocks centred | Align to a left edge; centre only a title screen's title |
| not-one-big-radius | more than half the boxes rounded 12 px or more | Radii that match the material (3 px paper, 0 px pixel art, 8 px plastic) |
| one-primary-action | 3+ buttons that all look the same, or not exactly one `data-primary` | One accent button for what the player most likely wants; the rest quiet |
| tabular-numbers | a number without `font-variant-numeric: tabular-nums` | Tabular figures so counters do not jiggle |
| readable-contrast | text under WCAG AA, or most text over gradients/glass | 4.5:1 for body text, 3:1 for large |
| visible-keyboard-focus | a control looks the same when reached with Tab | A clear `:focus-visible` ring; gamepads and keyboards need it |

## Workflow
1. **Screenshot the current screen** and run the lint: `npm ci && node tools/ui-lint.mjs <url or file>`.
2. **Write three lines about the world** before touching CSS: the material of the UI (a ledger, a ship's console, a carved stone), one accent colour that means "act", and the voice of the copy.
3. **Rebuild with the same content.** Do not cut features to pass the lint. Keep every action and number.
4. **Re-run the lint until all 12 pass**, then look at it next to the old one. A rule may be waived only with a written reason in the project (e.g. *the title screen gradient is the sky*).
5. Keep the lint in the project's test run so the next agent does not bring the gradient back.

## Files
- `tools/rules.js`: the 12 rules, run inside any page as `window.uiLint()`; reads computed styles only.
- `tools/ui-lint.mjs`: CLI and `lintPage(page)` for puppeteer, adds the Tab focus check.
- `example/before/` and `example/after/`: the same Tidewater pause menu (a small trading-boat game), generic and rebuilt.
- `test/ui.test.mjs`: 19 checks: before fails 11 rules, after passes all 12, and 12 mutations each re-add one tell to the good page and must be caught.

## Do not
- Copy another game's UI to escape the generic look. Derive it from your own world.
- Hide problems from the lint (for example by drawing text into a canvas). The rules stand for players, not for the script.
