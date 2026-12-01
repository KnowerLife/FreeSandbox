---
name: free-game-stack
description: Choose the smallest free, open-source tool stack for a game and wire it up - engine, physics, levels, pixel art, audio, branching dialogue, online multiplayer and shipping to itch.io - from 12 well-known free repos (Godot, Phaser, Babylon.js, Matter.js, PixiJS, Kaplay, LDtk, Piskel, Howler.js, ink, Colyseus, butler). Ships the 12 tools with checked licences and when to skip each one, a deterministic picker that turns a brief into one engine plus one tool per need, a pack step and a pre-upload check for HTML5 builds, and Lantern Courier, a tested example that uses Kaplay, ink, Matter.js and a Colyseus room. Use when the user wants to build a game for free, asks which open-source engine or libraries to use, has a "12 free repos" or "game studio for $0" list to turn into a project, or needs to add dialogue, multiplayer or an itch.io release to a small game.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **free-game-stack 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/free-game-stack/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **free-game-stack 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Free game stack

中文说明见 `SKILL.zh.md`. Module: **Release** · Tier: **Starter** · GameSkill original (MIT).

A list of twelve free repos is not a plan. Most games need one engine and two or three helpers; adding all twelve
makes a project that never ships. This skill makes the agent pick **one engine and at most one tool per need**,
say why each other tool is left out, build the smallest version, and check the build before it goes to itch.io.

## The twelve tools (licences checked 2026-11-03)

| Job | Tool | Licence | Pick it when | Skip it when |
|---|---|---|---|---|
| Engine | [Godot](https://github.com/godotengine/godot) | MIT | desktop or mobile, native 3D, anything bigger than a jam | a tiny web-only toy |
| Engine (web 2D) | [Phaser](https://github.com/phaserjs/phaser) | MIT | a small or medium 2D browser game | 3D |
| Engine (web 3D) | [Babylon.js](https://github.com/BabylonJS/Babylon.js) | Apache-2.0 | 3D in the browser | 2D, or native builds |
| Engine (tiny) | [Kaplay](https://github.com/kaplayjs/kaplay) | MIT | jams, first games, one-screen games | big tilemaps, many scenes |
| Renderer | [PixiJS](https://github.com/pixijs/pixijs) | MIT | thousands of sprites, your own loop | Phaser or Kaplay already covers it |
| Physics | [Matter.js](https://github.com/liabru/matter-js) | MIT | 2D ramps, stacking, joints on the web | Godot or Phaser (built in), 3D |
| Levels | [LDtk](https://github.com/deepnight/ldtk) | MIT | painting 2D levels, saved as JSON | 3D, one-screen games |
| Pixel art | [Piskel](https://github.com/piskelapp/piskel) | Apache-2.0 | frame-by-frame sprites, PNG sheets | painted or 3D art |
| Audio | [Howler.js](https://github.com/goldfire/howler.js) | MIT | plain web pages or PixiJS | the engine already plays sound |
| Story | [ink](https://github.com/inkle/ink) | MIT | branching dialogue | three lines of text |
| Multiplayer | [Colyseus](https://github.com/colyseus/colyseus) | MIT | online rooms with server-owned state | local co-op on one screen |
| Ship | [butler](https://github.com/itchio/butler) | MIT | pushing builds to itch.io | Steam-only or your own site |

The same data, with Chinese text and a fallback for each tool, is in `stack.json`. Licences change: read the
repo's LICENSE again before you ship, and keep each library's licence file with your build.

## Workflow

1. **Write the brief** (`example/brief.json`): `target` (`web-2d`, `web-3d`, `desktop-2d`, `desktop-3d`,
   `mobile`), `size` (`tiny`, `small`, `big`), `needs` (`physics`, `levels`, `pixel-art`, `audio`, `story`,
   `multiplayer`, `ship`, `many-sprites`). Ask the user only for what you cannot guess.
2. **Pick**: `node tools/pick-stack.mjs brief.json > stack.md`. It prints one engine, one line per need (a tool, or
   "no extra tool" with the reason) and the tools not used. Show it to the user before installing anything.
3. **Install only what was picked**, with pinned versions in `package.json` (`npm ci` later). Desktop apps
   (Godot, LDtk, Piskel) come from their official GitHub releases or sites; never from mirrors.
4. **Build one piece at a time and test each one alone** before joining them:
   - ink: write `.ink`, compile with `node tools/compile-ink.mjs story.ink web/story.json`, walk every choice.
   - physics: fixed 60 Hz steps (`Engine.update(engine, 1000 / 60)`), so a test gets the same result twice.
   - multiplayer: the server owns the state; clients send small requests and the room clamps them
     (`example/server/room.mjs`). Test with two clients and one cheating input.
5. **Pack** a web build that does not point into `node_modules`: `node tools/pack-web.mjs web dist`.
6. **Check before upload**: `node tools/check-ship.mjs dist` must print PASS (index.html at the top, relative
   paths only, no node_modules, no keys, inside itch.io's file limits).
7. **Ship** (only when the user says so): `butler login` once, then
   `butler push dist <user>/<game>:html5 --userversion 0.1.0`. On itch.io tick "This file will be played in the
   browser" for the HTML5 upload. A multiplayer game also needs the Colyseus server hosted somewhere; itch.io
   hosts static files only.

## Rules

- One engine. Do not mix Phaser, Kaplay and PixiJS in one game.
- Every extra tool must answer a need in the brief. If the engine already does it, use the engine.
- Keep API keys out of the client. A web game that needs a key needs a server.
- Credit each library and keep its licence text (MIT and Apache-2.0 both require it).
- Do not copy another game's name, characters or art; make your own or use CC0 assets.

## Worked example: Lantern Courier

`example/brief.json` asks for a tiny web-2D game with audio, story, multiplayer, physics and shipping. The picker
chooses **Kaplay** (engine and audio), **ink** (the dock keeper's briefing), **Matter.js** (a crate on a ramp,
because Kaplay's own physics is arcade-style), **Colyseus** (a relay room for up to four couriers) and **butler**,
and leaves out the other seven (`example/stack.md`). The game is in `example/web/`; `tools/make-chime.mjs` makes
its sound.

Run the tests with `npm ci && node test/run.mjs --shot shots/courier.png` (Node 18+, Chrome for the last check;
`CHROME_PATH` overrides `/usr/bin/google-chrome`). They check the tool data and licences, the picker on 3,840
briefs, every ink choice path, the Matter.js crate (same result twice), a two-client Colyseus room with a cheating
client, the pack and ship check, and the packed game in headless Chrome with real key presses.

## Files

- `stack.json`: the twelve tools, licence, when to pick or skip, fallback
- `tools/pick-stack.mjs`, `tools/compile-ink.mjs`, `tools/make-chime.mjs`, `tools/pack-web.mjs`, `tools/check-ship.mjs`
- `example/`: brief, picked stack, `story.ink`, `physics.mjs`, `server/room.mjs`, `web/` (the game)
- `test/run.mjs`, `test/serve.mjs`
