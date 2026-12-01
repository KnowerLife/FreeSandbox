# Credits and licences

- Skill text, `blender/`, `src/`, `tools/`, `test/`, `example/`, `shots/`: GameSkill original, MIT (see LICENSE).
- `example/rivet-launcher.*`: the "rivet launcher" is a fictional toy tool invented for this skill. It is not a real firearm,
  not modelled on any manufacturer's product and not taken from any game.
- `viewer/`: adapted from our own GameSkill original `threejs-fps-weapon-feel` (MIT). `viewer/vendor/three/`
  is three.js r186 with GLTFLoader, BufferGeometryUtils and SkeletonUtils, under the MIT licence in `viewer/vendor/three/LICENSE`.
- Idea only (no code, mesh, file or text used):
  - @Graalitoo on X: https://x.com/Graalitoo/status/2115007986670489799
    (split an AI-generated mesh into parts, rig it for first person and animate fire / reload / inspect)
- Used in testing, not shipped:
  - TripoSR, MIT, Copyright (c) 2024 Tripo AI & Stability AI: https://github.com/VAST-AI-Research/TripoSR
    (`shots/ai-route.png`: our generated concept image of the rivet launcher, the TripoSR mesh, then this skill's rig)
- Dev dependency: puppeteer-core (Apache-2.0) for the browser test only.
