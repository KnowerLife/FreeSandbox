# Brief — v148a modularization + UX pass

| Field | Value |
|---|---|
| DELIVERABLE | Modular ES-module frontend/backend tree; RU/EN i18n with selector; fixed collision/toast behavior; landscape-capable inventory; pixel player avatar; hold-right-mouse look-around; regenerated evidence and visual page |
| RUNTIME | Static browser ES modules with vendored Three.js; Node WebSocket server; no build step |
| SCOPE-IN | Split oversized JS into focused modules with stable facade entry points; language selection (RU/EN first) and string catalog; upward-teleport-under-block root-cause fix; readable persistent notification stack; wide landscape inventory; cross-device UX/UI audit and fixes; pixelated player model; RMB hold look-around |
| SCOPE-OUT | Public hosting/tunnels/router forwarding; new build tooling or npm installs; external 3D assets; raids/waves; full fluid simulation; Safari/real-device manual certification; changing server capacity/PVP contracts |
| ACCEPT | `node --check` 0 errors; `node --test tests/*.test.js` all pass; server invariants all pass; browser input/mobile/pwa/block-break/pixel-texture/perf/capacity gates pass; new deterministic gates for i18n, collision, notifications, RMB look, pixel avatar; 10+ scene visual evidence regenerated under `148a`; explicit user visual confirmation |
| BUDGET | Preserve workMs p95 <= 33.3 ms, median <= 25 ms; 32 clients tick p95 <= 20 ms; no npm dependencies; keep static serving |

## Assumptions
- `game.js`, `dom.js`, `AuthoritativeServer.js`, `main.js`, `textures.js`, `generate.js`, `storage.js`, `AudioEngine.js` are the priority extraction targets; other already-focused modules stay but are reorganized under clear directories.
- Public import paths used by tests/tools are preserved as thin facades so the refactor is behavior-preserving.
- Source/cache/import tag moves from `147i` to `148a`; `147i` visual artifacts are not reused.
- Russian is the default fallback UI language only if user preference/browser detection is unavailable; English remains fully supported.
