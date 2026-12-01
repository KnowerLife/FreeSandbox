## 这个 skill 做什么

只用免费开源工具，把一张角色图变成能用 WASD 操作的第三人称 3D 主角：TripoSR 或 TRELLIS.2 生成模型，UniRig 或 Blender 绑定，Quaternius 的 CC0 动画，再用无头 Blender 修正朝向、大小、落地和动画名，并用 GLB 检查器验收。Meshy、Tripo、Mixamo 只作为付费替代列出。

## 什么时候用

- 有一张角色图，想让它在 3D 游戏里走起来
- AI 生成的 GLB 太大、背对镜头、浮空，或者动画名游戏找不到
- 想找付费图片转 3D 和自动绑定服务的免费替代

## 怎么装

下载本页 ZIP，把 `image-to-3d-hero/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/image-to-3d-hero/install.md

## 最小示例

原创的低多边形小人 Bram，代替生成和绑定步骤的产出，故意带上常见问题（厘米单位、背对镜头、原点在腰部、工具风格的动画名）。Blender 脚本把它转 180 度、缩到 1.8 米、脚放到地面、动画改名为待机/走/跑/跳/动作；three.js 示例里用 WASD 走、Shift 跑、空格跳、E 挥手。

## 我们怎么测的

共 12 项：常见工具导出的动画名能识别成五个角色；检查器在原始文件上找出单位、原点和朝向三个问题，在修好的文件上 PASS；Blender 重新生成原始文件结果一致，修正脚本输出和仓库里的文件一致，对已修好的文件不再改动；代码里没有付费 API 调用和密钥；无头 Chrome 里用真实按键走、跑（速度约为走的 2.5 倍）、转向、跳起落地、挥手，原始文件加载时也被修正并在 HUD 里标出。结果在 `gameskill/test-report.json`。

## 和原帖的区别

原帖的流程用的是付费工具。这里只用 MIT 和 CC0 的免费工具（代码和模型权重的许可证都核对过），付费工具只列为替代；另外加上了 GLB 验收、Blender 自动修正和可运行的 three.js 示例。

## 搭配

- `glb-godot-acceptance`：把 GLB 导进 Godot 时验收
- `blender-game-optimization`：模型太重时先减面
