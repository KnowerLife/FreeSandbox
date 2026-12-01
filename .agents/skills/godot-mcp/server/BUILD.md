# How server/godot-mcp.mjs was built

GameSkill builds this file once and ships it, so you need only Node.js 18+ to run it:
no npm install, no npx, no download from anywhere but gameskill.dev.

- Source: godot-mcp 0.1.1 by Solomon Elias (Coding-Solo), MIT, commit
  1209744fad78f3998f98c7394fd0f6ef50da5281. Licence: LICENSE-godot-mcp.
- Bundled dependencies (from the author's package-lock.json): @modelcontextprotocol/sdk 0.6.0
  and zod 3.24.2, both MIT. Licence texts: THIRD_PARTY_LICENSES.md.
- Steps, on the commit above: `npm ci`, `npm run build` (the author's tsc build), then
  `esbuild build/index.js --bundle --platform=node --format=esm --target=node18 --legal-comments=eof --outfile=godot-mcp.mjs`
  with esbuild 0.28.1.
- The server code is unchanged: the bundle is the author's compiled build/index.js plus its two
  dependencies. scripts/godot_operations.gd is the author's file, unchanged; the server looks
  for it in scripts/ next to godot-mcp.mjs.
- sha256 of godot-mcp.mjs: 722803e4591fd742fbf6ba8d2f21f6f40c64750fc305fce8df12d4ab14115029
