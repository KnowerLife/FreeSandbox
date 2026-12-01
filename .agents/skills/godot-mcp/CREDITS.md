# Credits and licences

- Skill text (`SKILL.md`, `SKILL.zh.md`), `test/`, `example/`, `shots/`: GameSkill original, MIT (see LICENSE).
- `server/godot-mcp.mjs` and `server/scripts/godot_operations.gd`: godot-mcp 0.1.1,
  Copyright (c) 2025 Solomon Elias (Coding-Solo), MIT, https://github.com/Coding-Solo/godot-mcp
  at commit 1209744fad78f3998f98c7394fd0f6ef50da5281. Licence: `server/LICENSE-godot-mcp`.
  The code is unchanged. GameSkill only bundled the compiled server with its dependencies into one file
  (`server/BUILD.md` lists the steps and the sha256).
- Bundled inside `server/godot-mcp.mjs`: @modelcontextprotocol/sdk 0.6.0 (MIT, Anthropic, PBC) and
  zod 3.24.2 (MIT, Colin McDonnell). Licence texts: `server/THIRD_PARTY_LICENSES.md`.
- `example/firefly-jar/`: GameSkill's own project and pixel-art firefly, made for this skill; no existing game or IP.
- Not used: godot-mcp's README text, docs or images.
