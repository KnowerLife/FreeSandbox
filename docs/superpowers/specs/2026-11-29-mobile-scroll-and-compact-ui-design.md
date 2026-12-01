# Mobile scroll and compact UI fix — design spec

Date: 2026-11-29
Status: implemented and verified in v145 (scroll/compact base in v143; PE-style layout and full-screen landscape look in v145)

## Context

CubeCraft World is a full-screen browser game. On smartphones the start screen and the in-game pause/settings/crafting menus overflow the viewport, but `body { touch-action: none; overscroll-behavior: none }` disables touch panning globally. The user reported both that scrolling does not work and that the interface is too large.

The existing UI already has a density system (`data-ui-density` plus `--density-*` variables) and media queries for narrow screens, but the global touch-action rule defeats their scroll containers, and the default density is `normal` even on touch devices.

## Goals

1. Restore touch scrolling on the start screen and all in-game overlay menus on phones/tablets.
2. Keep drag-to-look and joystick gestures from scrolling the page or the game shell.
3. Make the default mobile UI visibly more compact without a manual settings change.
4. Preserve all gameplay behavior and desktop layout.

## Non-goals

- No new screen, component framework, or DOM restructuring.
- No change to world generation, rendering, input semantics, networking, or saves.
- No HTTPS/PWA install work in this change.

## Design

### Scroll model

- Remove `touch-action: none` from `body`. Keep `overscroll-behavior: none` on `html, body` to prevent rubber-banding at the document level.
- Keep `touch-action: none` only on gesture-capturing game surfaces: `#gameCanvas`, `.touch-look`, `.joystick` (and the existing `canvas` handlers). This preserves drag-to-look, joystick movement, and tap-to-break/place.
- Add `touch-action: pan-y`, `overscroll-behavior: contain`, and `-webkit-overflow-scrolling: touch` to scroll containers: `.screen`, `.overlay-menu`, `.menu-card`, `.settings`.
- On narrow screens, `.screen` becomes a top-aligned vertical scroll container (`display:block; overflow-y:auto; place-items:initial`) so content taller than the viewport can be reached from the first pixel. Desktop keeps the current centered grid.
- `.game-shell` remains non-scrolling; scrolling never moves the camera or the page during play.

### Compact mobile sizing

- In `Game` settings defaults, choose `uiDensity: isTouchDevice() ? 'compact' : 'normal'` when no saved preference exists. If a saved preference exists, respect it.
- Add a coarse-pointer/narrow-screen CSS pass that reduces: home hero padding and heading size, hides the decorative preview card below 520px, minimap to ~88px, hotbar slots to ~38px, touch action buttons to ~56px, and joystick to ~112px.
- Non-critical HUD pills (FPS, edits, status) may be hidden only below 430px; seed, selected block, health/hunger/air, menu, and target remain visible.
- Touch targets stay at least 44px where practical; compact density must not make controls harder to hit than the current mobile layout.

### Scope

- Files: `src/styles.css`, `src/game.js`.
- Tests/checkers: `tools/input_check.mjs`, `tools/block_break_check.mjs`, `node --check`, `node --test`.
- No save-format change is required because this is presentation-only; existing saved `uiDensity` values continue to work. The build/service-worker version was still bumped 142 → 143 so browsers invalidate cached CSS/JS.

## Acceptance criteria

1. With a phone-sized viewport, the start screen's Play button and seed field are reachable by touch scroll.
2. With a phone-sized viewport, pause menu, settings, and crafting content can be scrolled by touch.
3. Dragging on the game canvas or touch-look area does not scroll the document or reveal browser pull-to-refresh.
4. Joystick drag still moves the player; touch buttons still break/place/jump/eat/open menu.
5. Default `uiDensity` is `compact` on a fresh touch-device session; a saved `normal`/`comfortable` choice is preserved.
6. Desktop viewport layout and all existing automated checks remain green.

## Test plan

- Add a temporary browser check (not shipped as a permanent tool) using a mobile emulated viewport:
  - assert `document.scrollingElement.scrollHeight` and target container `scrollHeight > clientHeight`;
  - assert computed `touch-action` on `.screen`/`.overlay-menu` is `pan-y` and on canvas/joystick is `none`;
  - dispatch touch/wheel scroll on the start screen and menu and assert `scrollTop` increases;
  - assert canvas drag does not change `scrollTop`.
- Re-run `node --check`, `node --test`, `tools/input_check.mjs`, and both `tools/block_break_check.mjs` modes.
- Result: temporary phone-viewport checker passed 25/25; the four existing regression groups remained green (78/78 units, 14/14 input, both mesher modes).
- Follow-up result on v145: `tools/mobile_layout_check.mjs` passes 25/25 at 390x720 and 844x390, including zero overlaps/off-screen visible controls, hotbar centered between joystick and actions with 18px gaps, touch Jump/Break/Place/Eat/Menu/hotbar/joystick/look actions, one-column portrait menus, two-column landscape menus, and full-screen landscape drag-to-look reaching both screen edges while controls stay above it.

## Follow-up: Minecraft PE-style mobile layout (v144-v145)

- The approved v3 layout moved the joystick under the left thumb, centered the hotbar between the joystick and right action cluster, widened Jump, enlarged the drag-to-look zone, and placed Break/Place/Eat/Menu under the right thumb.
- Touch Jump was routed through `game.input.recordPress('action')` so it is consumed by the same fixed-step queue as Space and forwarded as `jump` in authoritative-network input; previous direct `game.jump()` only changed render velocity and could be overwritten by simulation.
- Portrait stacks the topbar/survival/minimap and uses one scrollable menu column. Landscape moves survival/minimap below the topbar, uses two menu/settings columns, and makes `.touch-look` fill the whole viewport (`left/right/top/bottom: 0`) beneath visible HUD/control panels (`z-index` ordering) so landscape drag-to-look reaches both screen edges without stealing taps from controls.
- UI presentation changed only; no save-format migration was required. The service-worker cache was bumped 143 -> 144 -> 145 so devices fetch the updated CSS/JS.

## Risks and mitigations

- **Risk:** allowing document panning breaks drag-to-look. **Mitigation:** `touch-action:none` stays on all gesture surfaces and `overscroll-behavior:none` stays on the document.
- **Risk:** compact default surprises existing touch users. **Mitigation:** saved density is respected; only fresh sessions change.
- **Risk:** hiding preview card or pills removes useful info. **Mitigation:** hide only decorative/non-critical items on the narrowest screens; keep seed, target, survival, menu, and hotbar.
