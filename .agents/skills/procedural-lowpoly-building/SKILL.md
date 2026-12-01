---
name: procedural-lowpoly-building
description: Build stylised low-poly buildings in code (no mesh files) from a small spec on top of a ModelKit of closed, outward-wound primitives (box, loft with independent width and depth, gable, pyramid, prism, grouped window grids), then prove them with a validator - plot bounds, height limit, triangle budget per detail tier, closed and outward meshes, every mass supported and every detail attached, level rooflines, and taper intent (e.g. "narrows on the side elevation only") measured from orthographic silhouettes - and with front, side, top and 3/4 renders where the rendered silhouette must match the measured one. Use when the user is making a city builder, board or tycoon game with code-built buildings, says a building "does not look right" from some angle, or wants buildings that stay readable and cheap at small sizes.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **procedural-lowpoly-building 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/procedural-lowpoly-building/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **procedural-lowpoly-building 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Procedural low-poly buildings

中文说明见 `SKILL.zh.md`. Module: **Art assets** · Tier: **Advanced** · gameskill.dev original (MIT).

Demo: three original, generic buildings (a corner bakery, a market hall with a clock tower, a harbour office
tower), each a spec in `src/buildings.js` built from `src/kit.js` and checked by `src/validate.js`. None of the
modules uses three.js or the DOM; `index.html` renders a turntable and a front / side / top contact sheet.
![contact sheet](shots/sheet.png)

## Run it
```bash
node test/serve.mjs              # http://localhost:8770/ (turntable)  ·  /?sheet (all buildings, four views)
npm test                         # 11 Node tests
npm ci && npm run test:browser   # 9 checks in headless Chrome, writes shots/sheet.png and shots/turntable.png + .gif
```

## Spec format
```js
{ id, name, tier: 1 | 2 | 3, plot: { w, d }, maxHeight,
  intent: { roof: 'gable' | 'pyramid' | 'level', taper: 'none' | 'side', taperFrom: 0..1 },
  parts: [{ name, kind: 'mass' | 'roof' | 'detail', material, mesh }] }
```
`mass` parts make the silhouette and must stand on the ground or on another mass; `roof` parts sit on a mass;
`detail` parts (windows, doors, bands, masts) must touch a mass or roof and are ignored by the silhouette.

## Checks (`validate(spec)`)
| Check | Rule |
|---|---|
| Plot and height | every vertex inside the plot, y ≥ 0, top ≤ `maxHeight` |
| Budget | triangles ≤ 400 / 1200 / 2400 for tier 1 / 2 / 3 |
| Mesh | each connected solid is closed (every edge used once each way) and has positive signed volume |
| Support | masses and roofs rest on the ground or on a mass top with overlapping footprint; details touch something |
| Level roof | the upper half of every roof part has one height |
| Taper intent | `side`: side width at the top < 0.8 × width just below `taperFrom`, front ≥ 0.95 |
| Render match (browser) | mask render of the masses vs `silhouette()` on the same grid: IoU > 0.9 for front and side |

## Agent steps
1. **Write down the intent before modelling.** Plot, height limit, tier, roof type, and which elevation narrows
   (front width and side depth are separate numbers). Turn feedback like "the roof should be flat" or "it only
   narrows from the side" into an `intent` field the validator can check.
2. **Massing first.** Build only the `mass` and `roof` parts, run `validate`, look at the front and side
   silhouettes. Fix proportions and taper before any window exists.
3. **Use a loft, not a stack of shrinking boxes,** for continuous taper. `loft([[y, halfW, halfD], ...])` keeps
   width and depth independent, so a side-only taper is one line and has no accidental steps.
4. **Details in groups.** Pick window rows and columns for the size the building is shown at, not the real
   floor count. Put them where the face is straight. Bands and masts are details: they must touch a mass.
5. **Spend detail by tier.** Low tiers: silhouette, roof and one or two signature features. High tiers: crowns,
   bands, entrances. Higher tier does not have to mean more triangles (the tier-3 tower here uses fewer than the
   budget allows); the budget is a cap, not a target.
6. **Validate in numbers, then look.** Run `npm test`, then open the contact sheet and actually inspect the
   front, side, top and 3/4 images. Passing checks does not prove the building reads well.
7. **Real buildings (optional).** If you model an existing building, collect a near-front elevation, a side
   about 90° away and an aerial or plan view from the source page (not search thumbnails). Note which forms are
   inferred, beware perspective (a level roof can look sloped from below), and never use AI-generated images as
   evidence. Stylise freely, but keep the identity: which side narrows, whether the roof is level, the signature
   bands and crown.

## Tests (2026-10-28)
- `npm test`: primitive volumes, closure and winding; ridge direction; window grids; all three buildings pass;
  tier budgets (and an over-budget building fails); outside plot and too tall; open mesh; inward faces;
  floating detail; unsupported mass; a raised roof corner; side-only taper (front straight, side narrows);
  a straight slab and an evenly tapering slab both fail the side-only intent; top-view footprint coverage.
- `npm run test:browser`: the contact sheet renders; each building validates in the browser; rendered front and
  side silhouettes match the measured geometry (IoU > 0.9); turntable switching; frame drawn; no console errors.

## Pitfalls
- Shrinking boxes for a taper: visible steps and a different silhouette from every side.
- Copying a crown or band count from one landmark to another.
- Measuring proportions from a single oblique photo.
- One window per real floor: moiré and a blown budget at board size.
- Checking only a nice 3/4 render: front and side errors hide there.

## Credits
Workflow ideas from the `building-reference-modeling` agent skill in
[OpenCityMaker](https://github.com/derek-wangpch/OpenCityMaker) by Derek Wang (MIT): multi-view references,
massing before facade, detail bands by tier, checking level roofs and one-axis taper in front and side views.
We wrote our own text and code; no text or code was copied. See `CREDITS.md`.
