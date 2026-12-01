## 这个 skill 做什么

教 agent 用 Godot 4 的音频 API：一次性音效、总线音量和静音、两首音乐交叉淡入淡出、按输出延迟校准的节拍时间，以及 3D 音频的常见坑。

## 什么时候用

- 给 Godot 游戏加音效、音乐和音量设置
- 音量滑块不对劲、音效被截断、音乐不循环
- 需要让动作卡在音乐节拍上

## 怎么装

下载本页的 ZIP，把 `godot-audio/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`audio.gd` 实现 skill 的 4 个模式，`default_bus_layout.tres` 带 Music、SFX、Voice 三条总线，测试音在代码里生成，不带音频文件。

## 我们怎么测的

在 Godot 4.7.2 无头模式下跑 14 项检查。Godot 的空音频驱动照样混音，所以可以用总线电平表实测：滑块 0 被限制在 -80 dB 而不是 -inf；滑块 0.5 实测音量降约 6 dB；静音的总线完全无声；拼错的总线名返回 -1；max_polyphony 默认是 1；循环音乐持续播放；校准后的播放时间在前进；交叉淡化结束后旧曲停止、新曲到 0 dB 并交换角色。结果在 `gameskill/test-report.json`。

## 搭配

- `audio-design`：混音思路，比如闪避（ducking）和音效变化
- `game-feel`、GameSkill 的 hit-juice：音画同步的打击反馈
- `save-systems`：保存玩家的音量设置
