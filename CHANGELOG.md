# Changelog

All notable changes to this project should be documented in this file.

The format is inspired by [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses lightweight semantic/pre-release tags where practical.

## [Unreleased]

- Nothing yet.

## [0.1.1] - 2026-12-02

### Added
- Custom `404.html` for GitHub Pages (RU/EN, styled to match FreeSandbox).
- GitHub Pages / 404 documentation in README.

### Changed
- README rewritten as bilingual RU/EN with screenshots, badges, quick start, controls, server/dev docs.
- Refreshed v148a screenshots/visual evidence and removed legacy v147/texture screenshot artifacts.
- CI badge pinned to `main`; fixed No Build Step badge anchor.

### Fixed
- Stale CI test expectations (save equipment shape, block event broadcast, net-chunk generation, SFX recipe list).

## [0.1.0] - 2026-12-01

### Added
- Browser-based voxel sandbox prototype with seeded terrain, biomes, caves, structures, mobs, bosses, equipment, crafting, and save/load.
- RU/EN i18n, HUD/settings, mobile/touch controls, PWA shell, and dedicated authoritative WebSocket server.
- Extensive deterministic checks/tools and visual evidence artifacts for the 148a pass.

### Changed
- Rebranded project to **FreeSandbox** and removed legacy branding references.
- Refactored major systems into modular ES modules while preserving stable facades/contracts.

### Notes
- Runtime remains static no-build ES modules with vendored Three.js.
- Visual acceptance for 148a evidence should be explicitly confirmed by reviewing `docs/screenshots/v148-visual-evidence-148a.html`.
