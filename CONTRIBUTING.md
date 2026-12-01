# Contributing to FreeSandbox

Thanks for your interest in improving FreeSandbox.

## Ground rules

- **Preserve runtime constraints:** static no-build ES modules, vendored Three.js, no npm install/build tooling added for core runtime.
- **Keep contracts stable unless explicitly changed:** PVP opt-in (`PVP=1`), `MAX_CLIENTS=32`, `MAX_SUBS=64`, 20 Hz snapshots with degrade, `/health`, `/metrics`, LAN HTTP, local HTTPS/PWA only.
- **Prefer small, verifiable changes.** Include evidence for gameplay/UI/perf changes.

## Development setup

```bash
git clone git@github.com:KnowerLife/FreeSandbox.git
cd FreeSandbox
python3 -m http.server 4173
# open http://localhost:4173
```

For the dedicated authoritative server:

```bash
node server/ws-server.mjs
# default ws://localhost:8788
```

## Checks

Run what applies before opening a PR:

```bash
node --check src/main.js src/game.js src/world/storage.js sw.js
node --check server/index.js server/ws-server.mjs server/app.mjs server/config.mjs
node --test tests/*.test.js
```

Useful targeted gates/tools (run as needed):

```bash
node tools/i18n_check.mjs
node tools/input_check.mjs
node tools/mobile_layout_check.mjs
node tools/pwa_check.mjs
node tools/block_break_check.mjs
node tools/pixel_texture_check.mjs
```

## Pull requests

- Describe the problem, change, and verification.
- Add screenshots/artifacts for visual or gameplay changes.
- Call out compatibility/migration/perf impact.
- Do not include unrelated generated artifacts unless they are intentional evidence.

## Reporting bugs / requesting features

Use GitHub issue templates. Include reproduction steps, expected/actual behavior, platform/browser, and logs/screenshots.
