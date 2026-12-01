# Final evidence — v148a

Updated: 2026-11-30T20:42:58+03:00

## Status
**PENDING USER VISUAL CONFIRMATION**. Automated gates pass; fresh 148a visual evidence generated; explicit user confirmation on that evidence is required before completion.

## 1. Gates / tests
| Check | Artifact | Result | Status |
|---|---|---:|---|
| Full recheck | `artifacts/recheck-148a-summary.txt` | `TOTAL_GATE_FAILURES=0` | PASS |
| Syntax | `artifacts/recheck-148a-summary.txt` | `checked=149 errors=0` | PASS |
| Unit tests | `artifacts/tests-148a.txt` | `154 pass, 0 fail` | PASS |
| Server invariants | `artifacts/server-148a.txt` | `7 pass, 0 fail` | PASS |
| i18n catalog/runtime | `artifacts/i18n-148a-check.txt`, `artifacts/i18n-runtime-148a.txt` | catalog 8/8, runtime 14/14 | PASS |
| Collision/toast | `artifacts/collision-toast-148a-check.txt` | 24/24 | PASS |
| UX/layout | `artifacts/ux-layout-148a.txt` | 41/41 | PASS |
| RMB look | `artifacts/rmb-look-148a.txt` | 17/17 | PASS |
| Avatar | `artifacts/avatar-148a-check.txt` | 51/51 | PASS |
| Equipment | `artifacts/equipment-148a-check.txt` | 26/26 | PASS |
| Mob AI | `artifacts/mob-ai-148a-check.txt` | 26/26 | PASS |
| Underground/settlements | `artifacts/underground-148a-check.txt`, `artifacts/settlements-148a-check.txt` | PASS | PASS |
| Input/camera/mobile/block/pixel/pwa/debug/firefox | corresponding `artifacts/*-148a*` | PASS (mobile 49/49, input 12/12) | PASS |
| Net/capacity/pvp | `artifacts/net-stress-148a.txt`, `artifacts/capacity-148a.json`, pvp artifacts | PASS; capacity 32/32, tick p95 5.778ms, 19.7Hz avg | PASS |
| HTTPS | `artifacts/https-148a.json` | `status=setup` (mkcert/certs absent, scope-out) | SKIP/SCOPE-OUT |

## 2. Performance (frozen runtime, 4x CPU, Yandex)
| Run | Artifact | Frames | p50 workMs | p95 workMs | Culling | Errors | Status |
|---|---|---:|---:|---:|---:|---:|---|
| Baseline | `artifacts/perf-148a-baseline.json` | 228/240 | 2.1 | 7.7 | 43.9/257.2 | 0 | PASS |
| Full | `artifacts/perf-148a-full.json` | 228/240 | 2.5 | 7.0 | 50.5/228.5 | 0 | PASS |

Budgets: p95 <= 33.3ms, median <= 25ms. Both pass.

## 3. Fresh 148a visual evidence
| Artifact | Value | Status |
|---|---|---|
| Visual JSON | `artifacts/visual-148a.json` | Generated (tag 148a) |
| Visual HTML | `docs/screenshots/v148-visual-evidence-148a.html` | Generated |
| Screenshots | `docs/screenshots/v148-*-148a.png` (16 scenes) | Present |
| Scenes | surface, third-person, pixel-avatar, rmb-look, inventory-filter, crafting-groups, equipment, landscape-inventory, toast-stack, underground, settlement, mobs-a, mobs-b, bosses, home-en, home-ru | Present |
| Screenshot tool internal checks | `artifacts/visual-148a.json` / console | 2 FAIL lines in latest run: not all 16 mob types rendered; not both bosses rendered. `inventory-filter`, `equipment`, `landscape-inventory` PASS. Screenshots still generated. |
| User visual confirmation | — | **PENDING** - requires explicit user confirmation after reviewing the fresh 148a HTML bundle |

## 4. Caveats
- HTTPS local cert setup out of scope; no public hosting/tunnels.
- `mob_kill` authoritative player->mob attack ingress not added; client-local attacks grant XP.
- Vendored Three.js may emit non-fatal headless `texImage3D` warning.
- Not a git repo; cannot commit/push.
- Assistant cannot self-certify visual quality; user confirmation required.

## 5. Completion gate
Mark COMPLETE only after user explicitly confirms visual quality of `docs/screenshots/v148-visual-evidence-148a.html`.
