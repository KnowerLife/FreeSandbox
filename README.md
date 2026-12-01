# FreeSandbox

<div align="center">

**Browser-based pixel-voxel sandbox. Mine, build, explore.**

[![CI](https://github.com/KnowerLife/FreeSandbox/actions/workflows/ci.yml/badge.svg)](https://github.com/KnowerLife/FreeSandbox/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Node 22+](https://img.shields.io/badge/node-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![No Build Step](https://img.shields.io/badge/build-none-static-blue)](#quick-start)
[![Three.js Vendored](https://img.shields.io/badge/Three.js-vendored-black?logo=three.js&logoColor=white)](./src/vendor/three.module.js)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

[Quick Start](#quick-start) • [Features](#features) • [Controls](#controls) • [Screenshots](#screenshots) • [Dedicated Server](#dedicated-server) • [Development](#development) • [Docs](#documentation)

</div>

---

## Overview

FreeSandbox is a lightweight voxel sandbox prototype inspired by Minecraft, with stylized pixel blocks and a no-build browser runtime. It runs as static ES modules with vendored Three.js, supports local saves, PWA install, RU/EN localization, and includes an optional dedicated authoritative WebSocket server.

> **Status:** active prototype (`v148a` evidence pass). Gameplay, UI, performance, and visual evidence are tracked in [`artifacts/game-progress.md`](./artifacts/game-progress.md) and [`docs/screenshots/v148-visual-evidence-148a.html`](./docs/screenshots/v148-visual-evidence-148a.html).

## Features

### World & gameplay
- **Seeded procedural terrain** with biomes, caves, underground layers, structures/settlements, water, trees, ores, and loot.
- **Block interaction**: break/place blocks, chunked rendering, greedy meshing for opaque blocks, instanced transparent/non-solid blocks.
- **Survival loop**: health, hunger, oxygen, fall damage, food, drops/pickup, crafting, inventory, equipment, mobs, and bosses.
- **Player experience**: first/third-person camera, pixel player avatar, hold-RMB look-around, HUD/minimap, notifications, settings.

### Engineering & runtime
- **No build step**: static ES modules + vendored Three.js.
- **Persistence**: local save, JSON export/import, `.freesandbox` export/import, legacy migration support.
- **PWA shell**: installable manifest/service worker for local/offline shell behavior.
- **i18n**: Russian and English UI, language selector, runtime/localized content names.
- **Dedicated server**: Node.js authoritative WebSocket server with `/health`, `/metrics`, opt-in PvP, auth hooks, validation/rate limits.

### Quality gates
- Deterministic browser tools/checkers for input, mobile layout, i18n, PWA, block break, pixel textures, camera, equipment, mobs, settlements, underground, perf/capacity, and more.
- Visual evidence bundle generated as screenshots + HTML report.

## Quick Start

### Requirements
- Python 3 for the simple static server, **or** any static HTTP server.
- Modern browser (Chromium recommended for full tool parity).
- Node.js 22+ for tests/tools/dedicated server.

### Run locally

```bash
git clone https://github.com/KnowerLife/FreeSandbox.git
cd FreeSandbox
python3 -m http.server 4173
```

Open: <http://localhost:4173>

> The game uses ES modules, so serve it over HTTP; do not open `index.html` directly via `file://`.

## Controls

### Desktop

| Input | Action |
|---|---|
| Click canvas | Capture mouse |
| `W A S D` | Move |
| `Mouse` | Look |
| Hold `RMB` | Look around (hold gesture) |
| `LMB` | Break block |
| `RMB` | Place selected block |
| `Space` | Jump |
| `Shift` | Sprint |
| `F` | Eat selected food |
| `1-8` / `Q E` / Wheel | Select hotbar slot |
| `V` | Toggle camera mode |
| `I` | Inventory |
| `F5` | Chunk debug wireframe |
| `Esc` | Pause / menu |

### Mobile / Touch

| Input | Action |
|---|---|
| Left joystick | Move |
| Drag look area | Look |
| Two-finger swipe | Open inventory |
| Buttons | Jump / Break / Place / Eat / Menu / Inventory / Camera |

## Screenshots

<details open>
<summary><strong>Gameplay & world</strong></summary>

| Home (EN) | Surface | Third person |
|---|---|---|
| ![Home EN](./docs/screenshots/v148-home-en-148a.png) | ![Surface](./docs/screenshots/v148-surface-148a.png) | ![Third person](./docs/screenshots/v148-third-person-148a.png) |

| Underground | Settlement | Pixel avatar |
|---|---|---|
| ![Underground](./docs/screenshots/v148-underground-148a.png) | ![Settlement](./docs/screenshots/v148-settlement-148a.png) | ![Pixel avatar](./docs/screenshots/v148-pixel-avatar-148a.png) |

</details>

<details>
<summary><strong>Mobs, bosses & combat</strong></summary>

| Mobs A | Mobs B | Bosses |
|---|---|---|
| ![Mobs A](./docs/screenshots/v148-mobs-a-148a.png) | ![Mobs B](./docs/screenshots/v148-mobs-b-148a.png) | ![Bosses](./docs/screenshots/v148-bosses-148a.png) |

</details>

<details>
<summary><strong>UI / inventory / equipment</strong></summary>

| Inventory filter | Equipment | Landscape inventory |
|---|---|---|
| ![Inventory filter](./docs/screenshots/v148-inventory-filter-148a.png) | ![Equipment](./docs/screenshots/v148-equipment-148a.png) | ![Landscape inventory](./docs/screenshots/v148-landscape-inventory-148a.png) |

| Crafting groups | Toast stack | RMB look |
|---|---|---|
| ![Crafting groups](./docs/screenshots/v148-crafting-groups-148a.png) | ![Toast stack](./docs/screenshots/v148-toast-stack-148a.png) | ![RMB look](./docs/screenshots/v148-rmb-look-148a.png) |

</details>

Full visual evidence: [`docs/screenshots/v148-visual-evidence-148a.html`](./docs/screenshots/v148-visual-evidence-148a.html)

## Dedicated Server

FreeSandbox includes an optional dedicated authoritative WebSocket server.

```bash
node server/ws-server.mjs
# [ws-server] listening ws://localhost:8788 ...
```

### Environment variables

| Variable | Default | Description |
|---|---:|---|
| `PORT` | `8788` | WebSocket server port |
| `SEED` | `1337` | World seed |
| `PVP` | off | Set `PVP=1` to enable opt-in PvP |
| `MAX_MSGS_PER_SEC` | `200` | Per-client message rate limit |
| `MAX_EDITS_PER_SEC` | `30` | Per-client edit rate limit |
| `AUTH_TOKENS` | `{}` | JSON token registry for auth hook |

Runtime contract defaults: `MAX_CLIENTS=32`, `MAX_SUBS=64`, 20 Hz snapshots with degradation, `/health`, `/metrics`.

Minimal legacy HTTP skeleton is also available: `node server/index.js`.

## Project Structure

```text
.
├── .github/                 # CI, issue/PR templates, release draft workflow
├── artifacts/               # Generated evidence, check outputs, visual artifacts
├── docs/                    # Plans, specs, architecture, screenshots, perf notes
├── locales/                 # Localization resources
├── server/                  # Dedicated/WS server and HTTP/HTTPS helpers
├── src/
│   ├── audio/               # Audio engine/SFX
│   ├── core/                # Constants, logging
│   ├── engine/              # Sim/net/protocol/voxel engine pieces
│   ├── entities/            # Mob defs/mesh
│   ├── features/            # Avatar, equipment, mobs, settlements, underground...
│   ├── i18n/                # Localization runtime
│   ├── input/               # Input/controller handling
│   ├── render/              # Rendering, textures, block geometry
│   ├── ui/                  # DOM/HUD/inventory/settings/PWA UI
│   ├── world/               # Generation, storage, save format
│   ├── game.js              # Stable game facade
│   └── main.js              # Browser bootstrap
├── tests/                   # Node test suite
├── tools/                   # Deterministic checks and evidence generators
├── index.html               # App entry
├── sw.js                    # Service worker
└── package.json
```

## Development

### Install

No runtime install is required for the browser game. For development checks, use Node 22+ already available on your system.

```bash
# optional: run tests/tools with local Node
/opt/homebrew/bin/node --test tests/*.test.js
```

### Useful scripts

```bash
npm run start      # python3 -m http.server 4173
npm run check:js   # syntax checks for core browser files
npm test           # node --test
```

### Common checks

```bash
node --check src/main.js src/game.js src/world/storage.js sw.js
node --check server/index.js server/ws-server.mjs server/app.mjs server/config.mjs
node --test tests/*.test.js

# targeted tools
node tools/i18n_check.mjs
node tools/input_check.mjs
node tools/mobile_layout_check.mjs
node tools/pwa_check.mjs
node tools/pixel_texture_check.mjs
node tools/block_break_check.mjs
```

## Documentation

- [Development Plan](./docs/DEVELOPMENT_PLAN.md)
- [Voxel Engine Architecture](./docs/VOXEL_ENGINE_ARCHITECTURE.md)
- [Current brief](./docs/brief.md)
- [Game progress / evidence status](./artifacts/game-progress.md)
- [v148 visual evidence](./docs/screenshots/v148-visual-evidence-148a.html)
- [Specs & plans](./docs/superpowers/)

## Releases & Packages

- **Releases:** use Git tags (`v*`) to trigger the draft release workflow in [`.github/workflows/release-draft.yml`](./.github/workflows/release-draft.yml). Create/publish releases from GitHub Releases UI after review.
- **Packages:** no npm package is published; this repo is a static browser game + optional Node server. If package publishing is needed later, add a scoped package name and publish workflow deliberately.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and follow the PR template.

- [Bug report](.github/ISSUE_TEMPLATE/bug_report.yml)
- [Feature request](.github/ISSUE_TEMPLATE/feature_request.yml)
- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Security policy](./SECURITY.md)

## License

[MIT](./LICENSE) © KNOWER LIFE
