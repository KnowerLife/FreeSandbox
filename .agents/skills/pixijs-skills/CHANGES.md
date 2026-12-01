# Changes

GameSkill edited 9 files from pixijs/pixijs-skills@83760c6f5346 (16 edits). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- pixijs-assets/SKILL.md: Assets.load([...]) returns an object keyed by URL, not an array, so array destructuring threw a TypeError (pixi.js 8.22.0, type check and Chrome run). Read the textures by key instead.
- pixijs-assets/references/gif.md: "pixi.js" does not export GifSprite (pixi.js 8.22.0); it is exported by "pixi.js/gif", which also registers the GIF loader.
- pixijs-color/SKILL.md: toArray() returns the array it filled, not the Color, so chaining .toRgbArray() threw a TypeError (pixi.js 8.22.0). Split into two calls on Color.shared.
- pixijs-core-concepts/references/renderers.md: The colour attachment type requires storeOp (pixi.js 8.22.0 typings, from WebGPU); added storeOp: "store".
- pixijs-custom-rendering/references/advanced-gpu.md: The colour attachment type requires storeOp (pixi.js 8.22.0 typings, from WebGPU); added storeOp: "store".
- pixijs-custom-rendering/references/advanced-gpu.md: Same as the edit above: storeOp is required on colour attachments (pixi.js 8.22.0 typings).
- pixijs-custom-rendering/SKILL.md: Filter.from() does not add a vertex shader: with only a fragment shader GlProgram throws "Cannot read properties of undefined (reading 'substring')" (pixi.js 8.22.0, Chrome run). Pass the exported defaultFilterVert as the vertex shader and correct the sentence that said one is supplied.
- pixijs-custom-rendering/SKILL.md: Filter.from() does not add a vertex shader: with only a fragment shader GlProgram throws "Cannot read properties of undefined (reading 'substring')" (pixi.js 8.22.0, Chrome run). Pass the exported defaultFilterVert as the vertex shader and correct the sentence that said one is supplied.
- pixijs-custom-rendering/SKILL.md: Filter.from() does not add a vertex shader: with only a fragment shader GlProgram throws "Cannot read properties of undefined (reading 'substring')" (pixi.js 8.22.0, Chrome run). Pass the exported defaultFilterVert as the vertex shader and correct the sentence that said one is supplied.
- pixijs-filters/SKILL.md: Filter.from() does not add a vertex shader: with only a fragment shader GlProgram throws "Cannot read properties of undefined (reading 'substring')" (pixi.js 8.22.0, Chrome run). Pass the exported defaultFilterVert as the vertex shader and correct the sentence that said one is supplied.
- pixijs-filters/SKILL.md: Filter.from() does not add a vertex shader: with only a fragment shader GlProgram throws "Cannot read properties of undefined (reading 'substring')" (pixi.js 8.22.0, Chrome run). Pass the exported defaultFilterVert as the vertex shader and correct the sentence that said one is supplied.
- pixijs-filters/SKILL.md: Filter.from() does not add a vertex shader: with only a fragment shader GlProgram throws "Cannot read properties of undefined (reading 'substring')" (pixi.js 8.22.0, Chrome run). Pass the exported defaultFilterVert as the vertex shader and correct the sentence that said one is supplied.
- pixijs-filters/SKILL.md: Filter.from() does not add a vertex shader: with only a fragment shader GlProgram throws "Cannot read properties of undefined (reading 'substring')" (pixi.js 8.22.0, Chrome run). Pass the exported defaultFilterVert as the vertex shader and correct the sentence that said one is supplied.
- pixijs-filters/SKILL.md: repeatEdgePixels is not a BlurFilter constructor option (the constructor ignores it and the typings reject it, pixi.js 8.22.0); it is a property, so set it after construction.
- pixijs-scene-mesh/references/mesh-plane.md: MeshPlane.geometry is typed as MeshGeometry, which has no width, height or build (pixi.js 8.22.0); the object is a PlaneGeometry, so cast it.
- pixijs-ticker/SKILL.md: _onRender is the field pixi.js itself uses to store the onRender callback (pixi.js 8.22.0), so a method of that name collides with it (type error, and the setter overwrites it). Renamed the method.
- 26 SKILL.md files (pixijs-accessibility/SKILL.md, pixijs-application/SKILL.md, pixijs-assets/SKILL.md, pixijs-blend-modes/SKILL.md, pixijs-color/SKILL.md, pixijs-core-concepts/SKILL.md, pixijs-create/SKILL.md, pixijs-custom-rendering/SKILL.md, pixijs-environments/SKILL.md, pixijs-events/SKILL.md, pixijs-filters/SKILL.md, pixijs-html-source/SKILL.md, pixijs-math/SKILL.md, pixijs-migration-v8/SKILL.md, pixijs-performance/SKILL.md, pixijs-scene-container/SKILL.md, pixijs-scene-core-concepts/SKILL.md, pixijs-scene-dom-container/SKILL.md, pixijs-scene-gif/SKILL.md, pixijs-scene-graphics/SKILL.md, pixijs-scene-mesh/SKILL.md, pixijs-scene-particle-container/SKILL.md, pixijs-scene-sprite/SKILL.md, pixijs-scene-text/SKILL.md, pixijs-ticker/SKILL.md, pixijs/SKILL.md): added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.1.0) and asks the agent to read https://gameskill.dev/skills/pixijs-skills/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/package-lock.json
- gameskill/examples/package.json
- gameskill/examples/tests/run_runtime.py
- gameskill/examples/tests/typecheck.mjs
- gameskill/examples/web/enemy.png
- gameskill/examples/web/hero.png
- gameskill/examples/web/runtime.html
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
