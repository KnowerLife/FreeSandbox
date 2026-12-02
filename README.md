<div align="center">

# FreeSandbox

**Browser-based pixel-voxel sandbox. Mine, build, explore.**  
**Браузерная пиксельная воксель-песочница. Добывай, строй, исследуй.**

[![CI](https://github.com/KnowerLife/FreeSandbox/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KnowerLife/FreeSandbox/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Node 22+](https://img.shields.io/badge/node-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![No Build Step](https://img.shields.io/badge/build-none-static-blue)](#-quick-start--быстрый-старт)
[![Three.js Vendored](https://img.shields.io/badge/Three.js-vendored-black?logo=three.js&logoColor=white)](./src/vendor/three.module.js)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)
[![404](https://img.shields.io/badge/404-custom_page-E05D44.svg)](./404.html)

[English](#english) • [Русский](#русский) • [Screenshots / Скриншоты](#screenshots--скриншоты) • [Docs](#documentation--документация)

</div>

---

## Screenshots / Скриншоты

> Visual evidence bundle / Набор визуальных артефактов: [`docs/screenshots/v148-visual-evidence-148a.html`](./docs/screenshots/v148-visual-evidence-148a.html)

<details open>
<summary><strong>Gameplay & World / Геймплей и мир</strong></summary>

| Home (EN) | Home (RU) | Surface |
|---|---|---|
| ![Home EN](./docs/screenshots/v148-home-en-148a.png) | ![Home RU](./docs/screenshots/v148-home-ru-148a.png) | ![Surface](./docs/screenshots/v148-surface-148a.png) |

| Third person / 3-е лицо | Pixel avatar / Пиксельный аватар | RMB look / Осмотр ПКМ |
|---|---|---|
| ![Third person](./docs/screenshots/v148-third-person-148a.png) | ![Pixel avatar](./docs/screenshots/v148-pixel-avatar-148a.png) | ![RMB look](./docs/screenshots/v148-rmb-look-148a.png) |

| Underground / Подземелье | Settlement / Поселение | Toast stack / Уведомления |
|---|---|---|
| ![Underground](./docs/screenshots/v148-underground-148a.png) | ![Settlement](./docs/screenshots/v148-settlement-148a.png) | ![Toast stack](./docs/screenshots/v148-toast-stack-148a.png) |

</details>

<details>
<summary><strong>Mobs & Bosses / Мобы и боссы</strong></summary>

| Mobs A | Mobs B | Bosses / Боссы |
|---|---|---|
| ![Mobs A](./docs/screenshots/v148-mobs-a-148a.png) | ![Mobs B](./docs/screenshots/v148-mobs-b-148a.png) | ![Bosses](./docs/screenshots/v148-bosses-148a.png) |

</details>

<details>
<summary><strong>UI / Inventory / Equipment</strong></summary>

| Inventory filter / Фильтр инвентаря | Equipment / Экипировка | Landscape inventory / Инвентарь в ландшафте |
|---|---|---|
| ![Inventory filter](./docs/screenshots/v148-inventory-filter-148a.png) | ![Equipment](./docs/screenshots/v148-equipment-148a.png) | ![Landscape inventory](./docs/screenshots/v148-landscape-inventory-148a.png) |

| Crafting groups / Группы крафта | | |
|---|---|---|
| ![Crafting groups](./docs/screenshots/v148-crafting-groups-148a.png) | | |

</details>

---

## English

### Overview

FreeSandbox is a lightweight voxel sandbox prototype inspired by Minecraft, with stylized pixel blocks and a no-build browser runtime. It runs as static ES modules with vendored Three.js, supports local saves, PWA install, RU/EN localization, and includes an optional dedicated authoritative WebSocket server.

> **Status:** active prototype (`v148a` evidence pass). Progress and evidence: [`artifacts/game-progress.md`](./artifacts/game-progress.md).

### Features

| Area | Highlights |
|---|---|
| **World** | Seeded procedural terrain, biomes, caves/underground, structures/settlements, water, trees, ores, loot |
| **Gameplay** | Break/place blocks, crafting, inventory, equipment, survival (HP/hunger/oxygen/fall), mobs, bosses, drops |
| **Player** | First/third-person camera, pixel avatar, hold-RMB look-around, HUD/minimap, notifications, settings |
| **Runtime** | Static ES modules, vendored Three.js, no build step, local save + JSON/`.freesandbox` export/import |
| **Web** | PWA manifest/service worker, RU/EN i18n, mobile/touch controls |
| **Server** | Optional Node.js authoritative WebSocket server, `/health`, `/metrics`, opt-in PvP, auth hooks, validation/rate limits |
| **Quality** | Deterministic tools/gates for input, mobile, i18n, PWA, textures, perf/capacity, gameplay systems |

### Quick Start

**Requirements:** Python 3 (static server) or any HTTP server; modern browser; Node.js 22+ for tests/tools/server.

```bash
git clone https://github.com/KnowerLife/FreeSandbox.git
cd FreeSandbox
python3 -m http.server 4173
```

Open <http://localhost:4173>.  
> Serve over HTTP (ES modules); do not open `index.html` via `file://`.

### Controls

<details>
<summary><strong>Desktop controls</strong></summary>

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

</details>

<details>
<summary><strong>Mobile / touch controls</strong></summary>

| Input | Action |
|---|---|
| Left joystick | Move |
| Drag look area | Look |
| Two-finger swipe | Open inventory |
| Buttons | Jump / Break / Place / Eat / Menu / Inventory / Camera |

</details>

### Dedicated Server

```bash
node server/ws-server.mjs
# [ws-server] listening ws://localhost:8788 ...
```

| Variable | Default | Description |
|---|---:|---|
| `PORT` | `8788` | WebSocket server port |
| `SEED` | `1337` | World seed |
| `PVP` | off | `PVP=1` enables opt-in PvP |
| `MAX_MSGS_PER_SEC` | `200` | Per-client message rate limit |
| `MAX_EDITS_PER_SEC` | `30` | Per-client edit rate limit |
| `AUTH_TOKENS` | `{}` | JSON token registry |

Contracts: `MAX_CLIENTS=32`, `MAX_SUBS=64`, 20 Hz snapshots with degradation, `/health`, `/metrics`. Legacy skeleton: `node server/index.js`.

### Development

```bash
npm run start      # python3 -m http.server 4173
npm run check:js   # core syntax checks
npm test           # node --test
```

```bash
node --check src/main.js src/game.js src/world/storage.js sw.js
node --check server/index.js server/ws-server.mjs server/app.mjs server/config.mjs
node --test tests/*.test.js
```

### Project Structure

```text
.
├── .github/                 # CI, templates, release draft workflow
├── artifacts/               # Evidence, check outputs, visual artifacts
├── docs/                    # Plans, specs, architecture, screenshots, perf
├── locales/                 # Localization resources
├── server/                  # Dedicated/WS server and HTTP/HTTPS helpers
├── src/                     # Game source (audio/core/engine/entities/features/i18n/input/render/ui/world)
├── tests/                   # Node tests
├── tools/                   # Deterministic checks and evidence generators
├── index.html               # App entry
└── sw.js                    # Service worker
```

### GitHub Pages / 404

- The repo includes a custom [`404.html`](./404.html) for GitHub Pages (RU/EN, styled to match FreeSandbox).
- To serve it, enable **GitHub Pages** in repository settings: **Deploy from branch** → `main` / `/ (root)`.
- The 404 page links back to the project home and GitHub repository.

### Releases & Packages

- **Releases:** no published releases yet. Tag `v*` triggers draft release workflow (`.github/workflows/release-draft.yml`). Example:
  ```bash
  git tag v0.1.0
  git push origin v0.1.0
  ```
  Then publish the draft in GitHub Releases.
- **Packages:** no npm package published. Repo is a static browser game + optional Node server.

### Contributing / Security / License

- [CONTRIBUTING.md](./CONTRIBUTING.md) • [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) • [SECURITY.md](./SECURITY.md)
- Bug report / Feature request: `.github/ISSUE_TEMPLATE/`
- License: [MIT](./LICENSE) © KNOWER LIFE

---

## Русский

### Обзор

FreeSandbox — лёгкая воксельная песочница-прототип, вдохновлённая Minecraft, со стилизованными пиксельными блоками и браузерным runtime без сборки. Проект работает на статических ES-модулях с vendored Three.js, поддерживает локальные сохранения, установку PWA, локализацию RU/EN и включает опциональный выделенный авторитативный WebSocket-сервер.

> **Статус:** активный прототип (проход evidence `v148a`). Прогресс и артефакты: [`artifacts/game-progress.md`](./artifacts/game-progress.md).

### Возможности

| Область | Что есть |
|---|---|
| **Мир** | Процедурная генерация по seed, биомы, пещеры/подземелье, структуры/поселения, вода, деревья, руды, лут |
| **Геймплей** | Ломать/ставить блоки, крафт, инвентарь, экипировка, выживание (HP/голод/кислород/падение), мобы, боссы, дроп |
| **Игрок** | Камера 1/3 лица, пиксельный аватар, осмотр удержанием ПКМ, HUD/миникарта, уведомления, настройки |
| **Runtime** | Статические ES-модули, vendored Three.js, без сборки, локальный save + экспорт/импорт JSON/`.freesandbox` |
| **Web** | PWA manifest/service worker, i18n RU/EN, mobile/touch управление |
| **Сервер** | Опциональный Node.js авторитативный WebSocket-сервер, `/health`, `/metrics`, opt-in PVP, auth hooks, валидация/rate limits |
| **Качество** | Детерминированные tools/gates: input, mobile, i18n, PWA, текстуры, perf/capacity, игровые системы |

### Быстрый старт

**Требования:** Python 3 (статический сервер) или любой HTTP-сервер; современный браузер; Node.js 22+ для тестов/tools/сервера.

```bash
git clone https://github.com/KnowerLife/FreeSandbox.git
cd FreeSandbox
python3 -m http.server 4173
```

Открыть <http://localhost:4173>.  
> Нужен HTTP (ES-модули); не открывайте `index.html` через `file://`.

### Управление

<details>
<summary><strong>ПК (клавиатура/мышь)</strong></summary>

| Ввод | Действие |
|---|---|
| Клик по canvas | Захват мыши |
| `W A S D` | Движение |
| `Мышь` | Осмотр |
| Удержание `ПКМ` | Осмотр удержанием (gesture) |
| `ЛКМ` | Сломать блок |
| `ПКМ` | Поставить выбранный блок |
| `Space` | Прыжок |
| `Shift` | Спринт |
| `F` | Съесть выбранную еду |
| `1-8` / `Q E` / Колесо | Выбор слота хотбара |
| `V` | Переключить камеру |
| `I` | Инвентарь |
| `F5` | Debug wireframe чанков |
| `Esc` | Пауза / меню |

</details>

<details>
<summary><strong>Мобильное / touch</strong></summary>

| Ввод | Действие |
|---|---|
| Левый джойстик | Движение |
| Свайп по зоне обзора | Осмотр |
| Свайп двумя пальцами | Открыть инвентарь |
| Кнопки | Прыжок / Ломать / Ставить / Есть / Меню / Инвентарь / Камера |

</details>

### Выделенный сервер

```bash
node server/ws-server.mjs
# [ws-server] listening ws://localhost:8788 ...
```

| Переменная | По умолчанию | Описание |
|---|---:|---|
| `PORT` | `8788` | Порт WebSocket-сервера |
| `SEED` | `1337` | Seed мира |
| `PVP` | выкл | `PVP=1` включает opt-in PvP |
| `MAX_MSGS_PER_SEC` | `200` | Лимит сообщений на клиента |
| `MAX_EDITS_PER_SEC` | `30` | Лимит правок на клиента |
| `AUTH_TOKENS` | `{}` | JSON реестр токенов |

Контракты: `MAX_CLIENTS=32`, `MAX_SUBS=64`, снапшоты 20 Hz с деградацией, `/health`, `/metrics`. Legacy skeleton: `node server/index.js`.

### Разработка

```bash
npm run start      # python3 -m http.server 4173
npm run check:js   # базовые syntax checks
npm test           # node --test
```

```bash
node --check src/main.js src/game.js src/world/storage.js sw.js
node --check server/index.js server/ws-server.mjs server/app.mjs server/config.mjs
node --test tests/*.test.js
```

## Documentation / Документация

- [Development Plan](./docs/DEVELOPMENT_PLAN.md)
- [Voxel Engine Architecture](./docs/VOXEL_ENGINE_ARCHITECTURE.md)
- [Current brief](./docs/brief.md)
- [Game progress / evidence status](./artifacts/game-progress.md)
- [v148 visual evidence](./docs/screenshots/v148-visual-evidence-148a.html)
- [Specs & plans](./docs/superpowers/)

## GitHub Pages / 404

- **EN:** Custom [`404.html`](./404.html) is included for GitHub Pages. Enable Pages: **Settings → Pages → Deploy from branch → `main` / `(root)`**.
- **RU:** В репозитории есть кастомная [`404.html`](./404.html) для GitHub Pages. Включите Pages: **Settings → Pages → Deploy from branch → `main` / `(root)`**.

## Releases & Packages / Релизы и пакеты

- **Releases / Релизы:** опубликованных релизов пока нет. Тег `v*` запускает draft release workflow (`.github/workflows/release-draft.yml`).
  ```bash
  git tag v0.1.0
  git push origin v0.1.0
  ```
  После этого опубликуйте draft в GitHub Releases.
- **Packages / Пакеты:** npm-пакет намеренно не публикуется. Репозиторий — статическая браузерная игра + опциональный Node-сервер.

## Contributing

См. [CONTRIBUTING.md](./CONTRIBUTING.md). Также: [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md), [SECURITY.md](./SECURITY.md), [CHANGELOG.md](./CHANGELOG.md).

## License

[MIT](./LICENSE) © KNOWER LIFE
