---
name: iteration-triage
description: Turn playtest feedback on a game's first playable version into a checked round of fixes. Each thing a player said becomes one item classed as gameplay (what the player must do), ui (what the screen tells them), feel (how the controls answer) or bug, with a quote, a reason, a change limited to that class's tune keys, and a measurable check. tools/triage.mjs lints the round, applies the changes, measures every metric before and after, proves each change is needed, and fails on regressions a fix caused elsewhere (a snappier jump that makes a gap impossible). Ships Tidepool Hop, an original one-level platformer with six metrics and a bot. Use when the user has a first version (often made by an agent) and a pile of feedback such as "it feels floaty", "I didn't know where to go", "this jump is impossible", or asks what to change next and how to know it worked.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **iteration-triage 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/iteration-triage/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **iteration-triage 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Iteration triage

中文说明见 `SKILL.zh.md`. Module: **Mechanics** · Tier: **Advanced** · GameSkill original (MIT).

After the first playable build, feedback arrives as a mixed list. Fixing it in one go hides which change did
what, and a fix for one complaint quietly breaks something else. This skill makes each round small, sorted and
measured.

![Tidepool Hop after round 1](shots/tidepool-hop.png)

## Run it
```bash
node tools/triage.mjs example/round-1-draft.json        # 3 fixes pass, but 2 regressions: FAIL
node tools/triage.mjs example/round-1.json --strict     # with the regression fix: PASS
node tools/triage.mjs example/broken-round.json         # 8 planted lint errors
node test/run_tests.mjs                                 # 16 checks (Node 22; Chrome for the page checks)
```
Play: serve this folder and open `example/tidepool-hop/index.html` (v1) or `...index.html?round=../round-1.json`.

## Sort each report
| Class | It is about | Typical words | Usually changes |
|---|---|---|---|
| gameplay | what the player has to do: rules, layout, goals, difficulty | "impossible", "boring", "too easy", "pointless" | level, rules, enemy and economy numbers |
| ui | what the screen tells the player | "didn't know", "couldn't see", "confusing" | HUD, prompts, arrows, menus, contrast |
| feel | how the controls answer | "floaty", "sluggish", "slippery", "it ignored my press" | gravity, speed, acceleration, coyote time, buffers, feedback |
| bug | the game does something never intended | "fell through", "froze", "score went negative" | code, with a test |
Ask before classing: is the player unable to do it (gameplay), unaware they can (ui), or able but it feels
wrong (feel)? "This jump is impossible" can be any of the three; measure first (`gapMargin`, `edgeJump`).

## Agent steps
1. **Collect** what players said, word for word, with the build it came from.
2. **Give the game metrics** (`metrics.js`): pure functions of the tune with a `good` range, and `AREAS` saying which
   tune keys each class may change. Build the sim so a metric can run it without a screen (see `sim.js`).
3. **Write the round** (`round-N.json`): up to three playtest items, each with `said`, `class`, `why`, `change`
   and `check`. One idea per item.
4. **Run `triage.mjs`.** Fix every lint error. Each item's check must pass after the round and fail without that
   item's own change (otherwise it does not show the problem). Any metric that was good and turned bad is a
   **regression**: add an item with `from: "regression ..."` instead of `said`, in that class's area.
5. **Ship the tune** (`--tune-out`) and keep the table (`--md`). Then **play again** before the next round: metrics
   say a fix landed, players say whether it was the right fix.

## Common problems
- One change for "make it better" touching five systems: split it, one idea per item.
- A feel complaint answered with a level edit (or the reverse): the area rule rejects it, so the class is decided.
- A fix that works but breaks another part (Tidepool Hop: the snappier jump shrinks the reach from 118 to 91 px and the
  104 px gap becomes impossible); regressions fail the round.
- Checks that already passed before the change, which prove nothing.

## Credits
The idea of splitting post-first-version iteration into gameplay, UI and feel comes from a post on X by
[@Haosen9527](https://x.com/Haosen9527/status/2119596785345978827) (idea only; no code or text was used).
Tidepool Hop, the tools and the text are ours. See `CREDITS.md`.
