## 这个 skill 做什么

Codixel 的核心观点是「agent 不是画师，它只会写代码」。所以遇到角色、生物这类复杂对象，它不凭空画，而是先要一张参考图，再用自带的 `core/pixel.js`（约 2,000 行、零依赖）一步步做：去背景、像素化（缩放、减色、只在交界处抖动、清理杂点、修轮廓）、加骨骼、用缓动做动画、打包成 sprite sheet。每一步都拼成一张对比图给用户看，用户确认后才进入下一步。它还带了火焰、烟、光束和天空、岩石、树、水等代码绘制工具。

## 什么时候用

- 有一张角色或生物的参考图，想做成像素 sprite 并让它动起来
- agent 凭空画的像素角色很丑，想换成「从参考图出发」的做法
- 用代码画像素道具和场景，要求光照统一、色阶有色相偏移

## 怎么装

下载本页的 ZIP，把 `codixel/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/codixel/install.md

## 最小示例

`gameskill/examples/` 用一张我们自己画的参考图（一只原创的「灯蛾」小生物，平滑渐变、纯色背景），按 SKILL.md 第 2 节走完：去背景；因为成品不到 64 像素，按 skill 的规定先在 192 像素宽的干净大图上给身体和两片翅膀绑骨，做 8 帧扇翅循环；再把每一帧像素化到 48 像素宽，所有帧共用第一帧的调色板；最后拼出步骤图和逐帧图，导出 GIF 和 sprite sheet。

## 我们怎么测的

在 Node 22 里直接调用 skill 自带的 `core/pixel.js`：检查背景去干净、色数不超过设定、轮廓没有单像素凸起和小洞、每个像素都分到了骨骼、8 帧尺寸一致、循环首尾帧相同、sprite sheet 的行列和帧数正确。结果在 `gameskill/test-report.json`。

## 关于 8 方向角色

常有人问的「一张角色图出 8 方向」需要图像模型补出没画的方向（AutoSprite 等商业工具）。Codixel 只负责「有参考图之后」的部分：每个方向给一张参考图，后续帧沿用第一帧的调色板，就能做出风格一致的多方向 sprite。

## 搭配

- `pixelfx`：现成的像素特效
- `godot-animation`：把 sprite sheet 放进 Godot 播放
- `sprite-gen`：用图像模型批量出 sprite 再整理
