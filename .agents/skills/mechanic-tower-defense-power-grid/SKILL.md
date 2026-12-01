---
name: mechanic-tower-defense-power-grid
description: Tower-defense power-grid rules on top of an ordinary path-and-waves game. Towers fire only while linked to the power source through relays (breadth-first search; towers never pass power on), a fixed capacity is shared in a stable order (priority, then build order, then hops) so a new tower can never black out an old one, selling or losing a relay recomputes everything downstream and reports a brownout, a movable light beam gives +25% damage and 15% slow inside its spot, and at night towers see only 70% of their range unless the enemy is lit by the beam, the source lamp or a powered relay. Use when the user is building a tower defense and wants power, energy, pylons, relays, lighting or night waves, or when their grid allocation feels random or towers flicker on and off.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **mechanic-tower-defense-power-grid 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/mechanic-tower-defense-power-grid/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **mechanic-tower-defense-power-grid 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Tower defense power grid, light and night

中文说明见 `SKILL.zh.md`. Module: **Gameplay mechanics** · Tier: **Advanced** · gameskill.dev original (MIT).

Demo, *Harbor Lamp*: a 16×9 Canvas 2D board with a lighthouse as the power source. All rules live in
`src/logic.js` (no DOM); `index.html` only draws, reads taps and runs waves.
![harbor lamp at night](shots/td-night.gif)

This skill covers only the grid, the beam and night sight. Paths, waves and targeting modes are ordinary
tower-defense work (see `tower-defense`); the demo keeps them minimal.

## Run it
```bash
node test/serve.mjs              # open http://localhost:8770/   (?demo runs a scripted night + brownout)
npm test                         # 14 Node tests
npm ci && npm run test:browser   # 11 checks in headless Chrome (touch taps), writes shots/td-night.png + .gif
```
Controls: tap a tool (Gun, Mortar, Frost, Relay, Sell, Beam), then tap the board. Keys 1-4, X sell, B beam, N night.
With Beam selected, drag to steer the light.

## Rules (defaults in `TYPES` and `RULES`)
| Rule | Value |
|---|---|
| Links | a transmitter (source 3.5 cells, relay 3 cells) links any node within its range; towers only receive |
| Connected | breadth-first search from the source through relays; `hops` = links from the source |
| Capacity | source gives 10⚡; gun 2, mortar 3, frost 2; relays draw nothing |
| Allocation order | `priority` (player pin) → build order (older first) → fewer hops |
| States | powered · connected but over capacity (⚡!) · not connected (⚡✕) |
| Sell | 70% refund, full recompute, `lost` / `gained` lists returned for a brownout pop-up |
| Beam | radius 1.6 cells, moves at 6 cells/s toward where you aim; inside: damage ×1.25, speed ×0.85 |
| Lamps | source 2.2 cells, powered relay 1.5 cells; unpowered relays are dark |
| Night | a tower sees an enemy beyond 70% of its range only if the enemy is lit |

## Agent steps
1. **Model nodes, not towers.** One list of `{id, type, x, y, priority}`; derived fields (`connected`, `hops`,
   `powered`, `links`) are rewritten by one `recompute(grid)` call. Never patch them by hand.
2. **Recompute on every change** (build, sell, destroy, priority change). It is cheap: BFS over a few dozen
   nodes. Diff the powered set before and after and return `lost` and `gained`.
3. **Towers do not relay.** Otherwise players chain towers across the map and relays become pointless.
4. **Stable allocation.** Sort by priority, then build order, then hops. If distance comes first, building a
   cheap tower near the source silently turns off an older one far away. With build order first, a new tower
   that does not fit simply shows ⚡! and the player decides (sell, add a pin, or build elsewhere).
5. **Make the cause visible.** Draw live cables (animated), grey cables to unpowered nodes, link-range rings
   around transmitters, ⚡! vs ⚡✕ on towers, and flash the towers in `lost` with a BROWNOUT pop-up.
6. **Beam as a moving spot.** Store an aim point and move toward it at a capped speed, so the beam is a
   resource the player has to manage, not a free global buff. Apply the damage bonus at hit time and the slow
   in movement, both by checking `inBeam` the same way.
7. **Night sight is one function.** `canSee(grid, beam, tower, enemy, night)` is used by targeting and by
   rendering (dim eyes for enemies no tower can see), so what the player sees matches what towers shoot.
8. **Lamps tie night to the grid.** Powered relays light their surroundings, so a brownout also darkens part
   of the board. That makes relay placement matter twice.
9. **Prove it with fights, not just unit checks.** The tests run the same wave against the same layout with
   and without a relay, and at night with and without the beam, and require a clear difference.

## Tests (2026-10-28)
- `npm test`: link range, relay bridge and chain, towers never relay, capacity cut-off with priority pin,
  build order beats distance, selling a relay reports downstream losses, selling a tower frees capacity,
  source/occupied-cell guards, capped beam speed, night 70% sight and beam reveal, lamps (powered vs
  unpowered relay), beam damage and slow, a full wave held vs leaked without the relay, a night wave won
  only with the beam.
- `npm run test:browser`: starting layout powered, over-capacity build shows unpowered, out-of-range
  build is not connected, selling a relay browns out and frees power, rebuilding restores the older tower,
  path cells blocked, beam tap and travel, night hides far enemies, scripted demo (night, brownout,
  rebuild, kills), the demo holds early waves, frame drawn, no console errors.

## Pitfalls
- Allocation that depends on array order or distance: towers flicker when unrelated things are built.
- Checking power only when a tower is built: selling a relay leaves "zombie" towers firing.
- Applying the beam bonus by colour or render state instead of the same `inBeam` test as movement.
- Night rules that hide enemies on screen but not from targeting (or the reverse).
- Beam that teleports: it stops being a decision.

## Credits
Design ideas from [Last Beacon](https://github.com/stackloomdev/last-beacon) by stackloomdev (MIT): towers
powered from a lighthouse through relays with limited capacity, a steerable light that adds damage and slow,
and night sight that depends on light. Code, layout, numbers for links and capacity, and text are ours.
See `CREDITS.md`.
