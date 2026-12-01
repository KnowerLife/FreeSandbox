# Credits and licences

- Skill text, `src/`, `test/`, `index.html`: gameskill.dev original, MIT (see LICENSE).
- Ideas only (no code copied) from two MIT-licensed projects in the awesome-gpt-6-astra catalog:
  - BLACKWATER by Hiraeth010, https://github.com/Hiraeth010/blackwater (MIT): recoil with recovery,
    aim-down-sights blend, movement sway and muzzle flash in a three.js FPS.
  - SANDLINE by xilinnihao-afk (© SANDLINE contributors), https://github.com/xilinnihao-afk/sandline-threejs-fps
    (MIT): phone twin-stick controls with a right-side look zone and precision aim.
- `vendor/three/`: three.js r186 (0.186.1), MIT, © 2010-2026 three.js authors (`vendor/three/LICENSE`).
  `three.module.min.js` is an esbuild-minified bundle of the unmodified `three.module.js` + `three.core.js`.
- Art: built at runtime from three.js primitives and a canvas-drawn flash. No model, image or sound files.
- Dev dependency for the browser test only: puppeteer-core (Apache-2.0), installed by `npm ci`, not shipped.
