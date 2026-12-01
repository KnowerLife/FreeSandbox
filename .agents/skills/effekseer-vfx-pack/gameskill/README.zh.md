## 这个 skill 做什么

一包两个 skill，来自 KanaWorks_AI。`effekseer-vfx` 让 agent 用 Python 配方写实时游戏特效（打击、斩击、弹道、爆炸、光束、蓄力、护盾、治疗），用官方 EffekseerCore 编译成 `.efk`，再在 Godot 里渲染成逐帧胶片图给 agent 自己看，一轮只修一类问题。`vfx-review` 是独立的评审 skill：交给另一个没看过配方的 agent，按图片和评分标准打分，作者不给自己打分。另有视频模型做序列帧、Unity URP 元素技能两条可选路线。

## 什么时候用

- Godot（或任何能播 Effekseer 的引擎）游戏需要打击、技能、弹道、爆炸类特效
- 想让 agent 看着真实渲染的帧改特效，而不是凭空猜
- 需要一个独立评审来判断特效到底好不好

## 怎么装

下载本页 ZIP，解压到 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。会得到并排的 `effekseer-vfx/`、`vfx-review/`（评审 skill 必须挨着主 skill），以及放许可证和我们测试的 `effekseer-vfx-pack/`。第一次用时先跑 `vfx doctor`，它会告诉 agent 该跑哪个安装脚本；下载约 250 MB，要先问用户。作者的安装脚本在 macOS ARM64 和 Windows 上支持编译和渲染；Linux x64 请跑我们测过的 `sh effekseer-vfx-pack/gameskill/linux-setup.sh`，它用同一个 Effekseer 1.80.7 和微软官方的 .NET 9.0.20 Linux 版，两个包都校验哈希。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/effekseer-vfx/install.md

## 最小示例

`gameskill/examples/` 里是我们自己写的特效 `VFX_Lantern_Pop`（灯笼爆开）：先写节拍和分层计划（brief），再写配方：暖光鼓起、一帧白闪、金色冲击、空气环、放射火星、慢慢往下飘的纸灰余烬和烟。按 skill 的规矩一轮只改一件事，改了 4 轮：和自带的重击太像、图层活得比特效长、尾巴太暗看不见，最后 lint 和 review 都没有问题。

## 我们怎么测的

在 Debian 12 x64 上：跑 `linux-setup.sh`，`vfx doctor` 三种模式都就绪；新建项目 `vfx init`（装官方 Effekseer Godot 插件，含 Linux 库），加入自带的重击和火焰两组示例和我们的特效；brief 校验、lint 无错误，EffekseerCore 编译出全部 `.efk`；用 Godot 4.7.2 在 xvfb 下渲染重击和我们特效的胶片图，检查图片不是空白、我们的特效没有评审标记；再检查 `review-handoff` 能写出给独立评审的说明、`texture-info` 能测贴图。结果在 `gameskill/test-report.json`。

## 注意

KanaWorks 另外发布的 90 个特效素材包，图片用的是 KanaWorks_AI VFX Asset License 1.0，不是开源许可证，我们不托管也不转发，只在常见问题里说明。本 skill 和它自带的 16 个示例特效是 MIT。

## 搭配

- `pixelfx`：像素风特效
- `game-feel`：把特效和顿帧、震屏一起调
- `godot-shaders`：需要自定义着色器时
