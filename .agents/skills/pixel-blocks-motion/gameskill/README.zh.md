## 这个 skill 做什么

完全用代码做像素风动效：先按节拍写分镜表，再在 320×180 的帧缓冲上画场景，出探针截图表检查，最后用 ffmpeg 大约 1 秒渲染出 MP4 或 GIF。音效由场景里的 cue 现场合成 8-bit 声音，和画面用同一套时间，不会错位。不需要浏览器、npm 包或 API key。

## 什么时候用

- 给像素或街机风格的游戏做发布开场、升级/成就短片、标题卡
- 做 8-bit 风格的年度回顾或数据图表动画

## 怎么装

下载本页 ZIP，把 `pixel-blocks-motion/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。需要 Node 18+ 和 ffmpeg；要做中日韩文字时再装 Pillow。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/pixel-blocks-motion/install.md

## 和原仓库的区别

原作者在 THIRD_PARTY.md 里写明，番茄吉祥物、水印、生成的 chiptune 音乐和从冬青黑体（Hiragino）栅格化的中文字形表不在 MIT 范围内。GameSkill 的版本去掉了这些，换成我们自己的：用四种街机色画的像素灯笼主角、用 skill 自带的 chip 音色合成的 24 秒 chiptune、用 Noto Sans CJK（SIL OFL 1.1）重新烘焙的字形表。每处改动都写在 ZIP 里的 CHANGES.md。

## 最小示例

`gameskill/examples/lantern-run.mjs` 是我们写的 8 秒发布开场「LANTERN RUN」：标题一个字母一个八分音符地由方块落下拼出，灯笼主角跳着吃金币填满进度条，重拍上闪屏，最后停在闪烁的 PRESS START。

## 我们怎么测的

总分 37/37，结果在 `gameskill/test-report.json`。检查了品牌素材确实没有打包（番茄、原 chiptune、冬青黑体字形表、水印都不在，文件和代码里也不再提番茄）；我们的字形表来自 Noto Sans CJK，覆盖示例用到的每个字，字形完整没有被裁掉；我们的 chiptune 是 24 秒、可重复生成、中间没有静音。原仓库的三个示例和 16 秒合辑都能渲染出带音乐和音效的 MP4；探针截图里没有番茄的颜色、颜色数少于 40（没有抗锯齿）。我们的 Lantern Run 示例：截图表、同一帧两次渲染逐字节相同、最后一帧标题和 PRESS START 都亮着、第 12 拍闪屏反色、MP4 响度在 -14 LUFS 附近、GIF 640×360。另外修了一个问题：用 Noto Sans CJK 烘焙时原脚本会把字的下半截裁掉，我们让它把字垂直居中（写在 CHANGES.md）。

## 搭配

- `pixelfx`：像素特效循环
- `game-trailer-from-code`：代码做的游戏预告片
