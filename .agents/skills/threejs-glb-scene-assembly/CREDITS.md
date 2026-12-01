# Credits and licences

- Skill text, `src/`, `test/`, `index.html`: gameskill.dev original, MIT (see LICENSE).
- Inspiration only: workflow shared by @gkxspace on X, https://x.com/gkxspace/status/2114923036516471083.
- `assets/boat.glb`: our own TripoSR output (TripoSR code and weights MIT, © 2024 Tripo AI & Stability AI,
  https://github.com/VAST-AI-Research/TripoSR) from a fictional rowboat concept image we generated,
  optimised with `multiview-to-web-3d-asset` (`--preset mobile-prop --rotate z:30,y:-45`):
  277,732 → 2,908 triangles, 14.19 MB → 239 KB. gameskill.dev, MIT.
- Buoys, rocks, island and palms: procedural three.js geometry in `src/main.js`.
- `vendor/three/`: three.js r186 (0.186.1), MIT, © 2010-2026 three.js authors (`vendor/three/LICENSE`).
  `build/three.module.min.js` is an esbuild-minified bundle of the unmodified `three.module.js` + `three.core.js`;
  `addons/` files are copied unmodified.
- `vendor/three/addons/libs/draco/gltf/`: Google Draco decoder, Apache-2.0 (see `addons/libs/draco/README.md`).
- Sounds: synthesised at runtime with WebAudio; no audio files.
