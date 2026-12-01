## 这个 skill 做什么

游戏音频的混音思路：总线分组、滑块到增益的映射、对白时让音乐自动变小（闪避/ducking）、避免重复音效像机关枪、按节拍同步事件、自适应音乐。示例用 Godot 4.7，也写了 Unity 6.3 和 FMOD/Wwise 的对应做法。

## 什么时候用

- 规划游戏的音频总线和音量设置
- 对白盖不过音乐、音效听着重复
- 想让玩法事件卡在节拍上

## 怎么装

下载本页的 ZIP，把 `audio-design/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`mixer.gd` 实现 skill 的 4 个模式，总线是 Music → MusicDuck → Master，加上 SFX 和 Voice。

## 我们怎么测的

在 Godot 4.7.2 无头模式下跑 16 项检查，用总线电平表实测：滑块 0 真正静音，0.5 是 -12 dB；把滑块值直接当分贝用时 0.5 反而比满音量更响（skill 里提醒的坑）；侧链压缩器让音乐在对白时下降超过 6 dB，对白停止后约 1.6 秒回到 1 dB 以内（比 release_ms 的 400 毫秒慢，调参时要留意）；闪避总线降到 -12 dB 后玩家的音乐音量不变；随机器的音高和音量范围正确，多个脚步声能重叠；节拍计数随音乐前进。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-audio`：Godot 音频 API 的具体用法
- `game-feel`、GameSkill 的 hit-juice：打击音效和画面反馈配合
- `ccgs-launch-checklist`：上线前检查音量和混音
