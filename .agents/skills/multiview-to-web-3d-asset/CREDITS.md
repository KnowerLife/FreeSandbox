# Credits and licences

- Skill text, scripts, budgets, tests: gameskill.dev original, MIT (see LICENSE).
- Inspiration only: workflow shared by @gkxspace on X, https://x.com/gkxspace/status/2114923036516471083
  (no text, code or images copied).
- Test assets (downloaded by `scripts/fetch-sample.mjs`, not bundled):
  - WaterBottle, Microsoft, 2017, CC0-1.0, https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/WaterBottle
  - Lantern, Microsoft / sbtron (Draco version Frank Galligan), CC0-1.0, https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Lantern
- `examples/WaterBottle.mobile-prop.glb` is the CC0 WaterBottle after `--preset mobile-prop` (still CC0).
- AI test model: our own TripoSR output (rowboat, 277,732 tris) from a fictional concept image made
  for this test with Grok Bot's image tool. TripoSR code and weights: MIT, © 2024 Tripo AI & Stability AI,
  https://github.com/VAST-AI-Research/TripoSR, https://huggingface.co/stabilityai/TripoSR. The raw
  14 MB file is kept in the gameskill.dev source (`fixtures/`), not in this ZIP. The output, its
  optimised version `examples/boat-triposr.mobile-prop.glb` and `shots/ai-compare*`: gameskill.dev, MIT.
- `tools/triposr-cpu.patch`: our two-file change to TripoSR (commit 107cefd) for CPU boxes without a
  C++ compiler; it modifies MIT code © 2024 Tripo AI & Stability AI and stays under MIT.
- MCP configs in `mcp-loop.md` are quoted from the vendors' and clients' docs, linked there.
- Libraries (installed by npm, not bundled): glTF Transform (MIT), meshoptimizer (MIT),
  draco3dgltf (Apache-2.0), sharp (Apache-2.0).
