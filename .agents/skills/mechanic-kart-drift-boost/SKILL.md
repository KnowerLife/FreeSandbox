---
name: mechanic-kart-drift-boost
description: Arcade kart-racing drift-boost rules that reward skill without stacking into infinite speed: a drift that starts with a hop, charges through three tiers (faster when you steer into it), opens a short exit window on release where a button press fires the boost (no automatic boost), a counter-steer CUT bonus, one air boost after a ramp launch and one landing boost after touchdown (drift hops never count), boost time that takes the maximum instead of the sum, a two-second combo, and wall contact that cancels every pending window. Includes a fixed-step top-down kart model, a stadium track with walls and ramps, and a reference driver. Use when the user is building a kart or arcade racer, asks for Mario Kart style drift / mini-turbo / ramp tricks, or has drift boosts that stack, feel automatic, or can be spammed.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **mechanic-kart-drift-boost 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/mechanic-kart-drift-boost/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **mechanic-kart-drift-boost 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Kart drift boost

中文说明见 `SKILL.zh.md`. Module: **Gameplay mechanics** · Tier: **Advanced** · gameskill.dev original (MIT).

Demo, *Bayside Kart*: a top-down Canvas 2D stadium with three gold ramps. All rules live in
`src/logic.js` (no DOM); `index.html` only draws, reads input and shows the windows.
![kart](shots/kart.gif)

## Run it
```bash
node test/serve.mjs              # open http://localhost:8770/   (?autopilot to watch the reference driver)
npm test                         # 16 Node tests
npm ci && npm run test:browser   # 10 checks in headless Chrome (keyboard + touch), writes shots/kart.png + .gif
```
Controls: ↑ throttle, ←→ steer, Shift/Space drift, release, then **E** (or BOOST on touch) inside the window.

## Rules (defaults in `CONFIG`)
| Rule | Value |
|---|---|
| Drift starts | drift held + steer > 0.2 + speed ≥ 9 m/s; a 3.2 m/s hop (not a ramp) |
| Charge tiers | 0.7 / 1.5 / 2.4 s of drift; steering into the drift charges up to 1.6× faster |
| Release | tier ≥ 1 opens an **exit window of 0.85 s**; nothing is automatic |
| Boost time | tier 1/2/3 = 0.55 / 0.9 / 1.3 s; **CUT** (counter-steer ≥ 0.5 on release) +0.3 s |
| Ramp | one **air boost** (0.5 s) within 0.9 s after launch; one **landing boost** (0.7 s) within 0.65 s after touchdown |
| Stacking | `boost = max(remaining, new)`: chaining extends, never adds |
| Combo | another boost within 2 s → combo +1 (HUD and audio only) |
| Walls | speed × 0.55, charge and all pending windows cancelled |

## Agent steps
1. **Fixed step** (1/120 s). Inputs are sampled per frame; the boost press is consumed by the first step only.
2. **Separate "earning" from "spending".** Drifting earns a tier; releasing opens a window; a press
   spends it. Players who only hold drift get nothing, which is the skill gap.
3. **Windows are data**: `{ until, tier, cut, seconds }`. Expire them in one place and emit a
   `missed` event so the HUD can say so.
4. **Priority on one press**: exit > air > land. One press, one boost.
5. **Hop ≠ ramp.** Mark airborne-from-ramp (`fromRamp`) and open the landing window only for ramps,
   or players will hop-spam for landing boosts.
6. **Max, not sum**, for boost time. Same for any stackable speed effect.
7. **Walls cancel.** Scraping a wall is the mistake; it should cost the reward, not just speed.
8. **Events out** (`boost`, `driftStart`, `driftEnd`, `launch`, `land`, `wall`, `missed`) drive
   sparks, pop-ups and sound, so the rules stay free of rendering.
9. **Reference driver**: `autopilot` uses pure pursuit, drifts when the bend 20 m ahead turns more
   than 0.35 rad and holds it while the bend 9 m ahead lasts, counter-steers on release and takes
   every window. The tests make it lap 3 times with cut, air and land boosts and ≤ 3 wall hits;
   re-run after tuning.

## Tests (2026-10-28)
- `npm test`: tiers; drift needs speed and steer, hop opens no landing window; steering in charges
  faster; uncharged release gives nothing; window opens and fires; late press does nothing;
  CUT bonus; ramp air + land; landing window expiry; max-not-sum; combo and reset; wall cancels;
  boost speed cap and decay; 30 vs 144 fps; track projection and walls; reference driver 3 laps.
- `npm run test:browser`: render loop, autopilot CUT boost, air and land boosts, a lap with ≤ 2
  wall hits, frame drawn, keyboard throttle, E without a window does nothing, Shift drift → window →
  E fires, touch buttons, no console errors.

## Pitfalls
- Auto-boost on release: removes the skill and makes drifting on straights optimal.
- Adding boost durations: chains become permanent top speed.
- Opening landing windows for drift hops: hop-spam.
- Steering physics per frame instead of a fixed step: different lines at 60 and 144 Hz.

## Credits
Rule ideas from the written description of [APEX CLUB — Bay Kart Grand Prix](https://github.com/MartinDelophy/awesome-gpt-6-astra/tree/main/works/apex-club)
in the awesome-gpt-6-astra catalog (exit-boost window, counter-steer cut, ramp air and landing
boosts, max instead of sum, wall cancel). We read only its README; no code was used. Code, numbers,
track and text are ours. See `CREDITS.md`.
