# Reusable spec: <game name>
Write this after the game is good, from the finished game, so the next attempt can start much closer.

## Tech
One `index.html`, no external files; Canvas 2D / WebGL; Web Audio after the first input; 60 fps target.

## Controls
Desktop: <keys>. Phone: <gestures / buttons and where they sit>. Pause / restart: <...>.

## Core loop
<one paragraph: what the player does every few seconds, and why>

## Numbers that matter
| Thing | Value |
|---|---|
| Round / level length | <e.g. 90 s> |
| Player speed, enemy speed | <...> |
| Spawn rate and how it grows | <...> |
| Guarantees (pity timers, safe gaps, supply drops) | <...> |
| Boss phases / win condition | <...> |

## Content
<enemies, items, levels: a short list with one line each>

## Feedback
<hit flash, shake, particles, sounds for each event>

## Acceptance
- `node tools/check-game.mjs . ` PASS on desktop and `--mobile`
- <game-specific: e.g. "a perfect player survives the first 60 s", "restart resets score">

## Honest notes
Rounds: <n>. Hand edits: <...>. Known issues: <...>.
