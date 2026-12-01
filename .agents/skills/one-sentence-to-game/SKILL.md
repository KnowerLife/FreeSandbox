---
name: one-sentence-to-game
description: Turn a one-sentence game idea into a small, finished browser game with any coding model, and keep improving it without breaking it. A round-1 prompt template (classic core rules, one file, no external assets, keyboard and touch, restart, "small and finished beats big and broken", no clarifying questions), a first-round checklist, a one-change-per-round iteration loop with a creation log, a reusable spec written from the finished game, and tools/check-game.mjs - a headless Chrome checker that opens the game, records console and network errors, detects a blank first frame, presses keys, compares screenshots to see whether input changes anything, and writes PASS/FAIL plus a JSON report. Use when the user says "make me a game about ...", wants to one-shot a game with GPT, Claude, Gemini or another model, or has a generated game that is broken and keeps getting worse with each prompt.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **one-sentence-to-game 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/one-sentence-to-game/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **one-sentence-to-game 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# One sentence to game

中文说明见 `SKILL.zh.md`. Module: **Engine basics** · Tier: **Starter** · gameskill.dev original (MIT). Works with any model.

**Be honest about one-shot.** A single prompt sometimes gives a playable game, mostly for small games with
well-known rules. Most good generated games take several rounds. In the awesome-gpt-6-astra catalog, about 36
entries mention several rounds or iteration and 6 say outright they were not one-shot; the strongest, tested
entries all iterated, and the few one-shot claims are the authors' own. So plan for rounds 2 to N, and check
each one with a tool instead of trusting the model's "done".

## Files
- `templates/PROMPT.md` round-1 prompt and the one-change prompt · `templates/CHECKLIST.md` · `templates/CREATION.md` round log · `templates/SPEC.md` reusable spec
- `tools/check-game.mjs` (CLI) and `tools/check-core.mjs` (pure helpers, unit tested)
- `fixtures/good`, `fixtures/broken`, `fixtures/frozen`: the checker must pass the first and fail the other two

## Run the checker
```bash
npm ci                                           # puppeteer-core; Chrome from CHROME_PATH or /usr/bin/google-chrome
node tools/check-game.mjs path/to/game           # folder with index.html, a single .html file, or an http(s) URL
node tools/check-game.mjs path/to/game --mobile  # 390x844 with touch
node tools/check-game.mjs path/to/game --keys "ArrowRight:600,Space" --out check-report
npm test && npm run test:browser                 # 6 unit tests, 6 fixture checks
```
It waits `--wait` ms (1500), takes `1-start.png` and `2-idle.png`, clicks or taps the middle, takes
`3-before-keys.png`, presses the keys, takes `4-after-keys.png`, and writes `report.json`.

| Result | Rule |
|---|---|
| FAIL | any page error, console error, failed request or HTTP ≥ 400 (a missing favicon is only a warning) |
| FAIL | first frame blank (fewer than 3 colour bins or almost no brightness variance), or blank after input |
| FAIL | input changed < 0.2 % of pixels (compared with both the pre-key frame and the first frame); `--no-input-check` turns this off for menus or idle games |
| warn | the game changes by itself about as much as with input (the check cannot prove controls; look at the screenshots), no title, sideways scrolling, load > 5 s |
| exit | 0 PASS · 1 FAIL · 2 could not run (bad URL, no Chrome) |

PASS means "not obviously broken". It does not mean fun, fair or finished; you still play it.

## Agent steps
1. **Round 1.** Fill `templates/PROMPT.md` with the user's sentence. Name the closest classic game so the model
   keeps proven rules. Ask for one file and no assets; it removes most first-round failures (missing files, CDN,
   CORS).
2. **Check before you look.** Run `check-game` on desktop and `--mobile`. Read `report.json` and the four
   screenshots. Then play for two minutes and go through `templates/CHECKLIST.md`.
3. **One change per round.** Pick the first "no". Describe it as an observation ("after 20 s rocks stop
   falling"), state the expected result, and say "change only this". Several fixes in one prompt is how a working
   game gets rewritten and broken.
4. **Re-check every round** and log it in `CREATION.md` (prompt, what changed, verdict, screenshot). If a round
   makes the verdict worse, revert to the previous file instead of asking for a fix of the fix.
5. **Three strikes.** If the same problem survives three rounds, shrink the feature or write a short spec for
   that one system (numbers, states, edge cases) and ask for it alone.
6. **Write the reusable spec** (`templates/SPEC.md`) from the finished game: tech limits, controls including
   phone, the numbers that make it work, guarantees, acceptance checks and honest notes. The next game in that
   genre starts from the spec, not from one sentence.
7. **Do not promise one-shot** to the user. Report the number of rounds and any hand edits.

## Tests (2026-10-28)
- `npm test`: PNG decoding with every row filter (RGB and RGBA), blank detection, frame diff, key script and
  argument parsing, verdict rules, favicon noise.
- `npm run test:browser`: the good fixture passes on desktop and phone with four screenshots and a report; the
  broken fixture fails on the 404 asset and names the missing function; the frozen fixture fails only on "no
  visible response to input"; `--no-input-check` passes it; an unreachable URL exits 2.

## Pitfalls
- Trusting "the game is complete" from the model without opening it.
- Fixing five things per round: something that worked breaks, and you cannot tell which change did it.
- Asking for assets the model cannot make, or CDN links that fail offline.
- Judging only on desktop when players will tap.
- Treating PASS as "good game".

## Credits
Prompt and process ideas, no code: the public one-shot prompts in
[gpt6-astra-one-shot-games](https://github.com/Ayi1337/gpt6-astra-one-shot-games) by Ayi1337 (no licence, linked
only), the reusable-spec structure of THUNDERFALL's `PROMPT.md` (CC0) and the iteration notes of APEX CLUB, both in
[awesome-gpt-6-astra](https://github.com/MartinDelophy/awesome-gpt-6-astra). Templates, checker and text are ours.
See `CREDITS.md`.
