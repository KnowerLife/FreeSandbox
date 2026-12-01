## 这个 skill 做什么

GameSkill 出品（MIT）。用代码把你自己正在运行的游戏做成一段 15 秒的 Steam 实机预告片和全套商店图片：虚拟时钟逐帧采集（每次结果都一样）、JSON 剪辑表、中英字幕烧录加 SRT 文件、跟着游戏事件响的合成配乐、H.264/AAC 1920x1080 编码，再用检查器按 Steam 规则给出 PASS/FAIL：分辨率、30/60 fps、码率 5000 kbps 以上、44.1/48 kHz、响度和真峰值、Steam 从 6 段 1 秒片段拼成的 microtrailer、黑场和静止画面，以及 capsule、库图片和截图的尺寸。1.1 版新增节奏工具：找出每个剪辑点、空镜和黑帧，和剪辑表对照，并把剪辑点挪到音乐的拍子上；整个流程分阶段请用户确认。

## 什么时候用

- 第一次给游戏做 Steam 预告片、商店图或截图
- 预告片上传后 Steam 处理失败或者画面被改了
- 每次更新内容后用同一份剪辑表重新出片
- 剪辑点和音乐对不上，或者失败后有一段空镜

## 怎么装

下载本页的 ZIP，把 `game-trailer-from-code/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），在文件夹里运行 `npm ci`，重启 agent。需要 Node.js 22+、Chrome 和 ffmpeg。

## 最小示例

`node tools/make-trailer.mjs example/trailer.json` 大约 60 秒，用我们自己的游戏《灯蛾》生成 `out/trailer_en.mp4`、`out/trailer_zh.mp4`、两份 SRT、5 张截图、9 张 capsule 和库图片、商店动图和逐秒总览图。`node tools/check-trailer.mjs out/trailer_zh.mp4 --srt out/trailer_zh.srt --assets out/store` 输出 PASS。`node tools/rhythm.mjs --plan example/trailer.json` 给出让剪辑点卡拍的镜头时长。

## 我们怎么测的

`npm test` 跑 10 个 Node 测试：Steam 规格的每条规则、响度和真峰值、剪辑表规则、时间换算、中英 SRT、microtrailer 逐秒检测、PNG 和商店图尺寸、音效事件和 WAV。`npm run test:browser` 做 11 项端到端检查：在无头 Chrome 里完整出片，中英两个版本都通过全部检查；字幕只在该出现的地方不同；配乐跟着拍翅、得分和一次撞击；同一帧两次采集逐字节一致；故意做坏的文件（25 fps、1500 kbps、1024x576、22 kHz、开头 1.5 秒黑场）和无声文件都被判 FAIL，理由正确。第一次出片时检查器抓到 AAC 编码后真峰值 -0.9 dBTP 超标，已在编码参数里留出余量。

1.1 版：`npm test` 增加到 12 个（剪辑点和静止段检测、计划和实测对照、卡拍方案改完仍是合法的 15 秒剪辑表、4 个剪辑点全部落在 112 BPM 拍子上）；端到端增加到 13 项：成片里找到全部 4 个计划的剪辑点，没有静止段和黑帧，失误后游戏重新开始（5.77 秒）被报成计划外的剪辑点；在 4.5–5.5 秒叠一段白屏后，`--strict-cuts` 判 FAIL 并报出两个计划外的剪辑点。按 music-mv 的 0.5 秒窗口中位数量法，撞击后约 0.6 秒的空镜会被算成 1 秒，所以我们改成按连续帧量。

## 致谢

质检思路（黑场、静止画面、响度、开头几秒）和分阶段检查参考了 win4r 的 video-director（MIT），没有复制代码或文字。节奏工具改写自 Winhao 的 music-mv（MIT，许可证随包附带）里 `video_rhythm.py` 的剪辑点、黑帧和卡拍容差规则，分阶段确认来自它的六步流程。采集、剪辑表、Steam 检查、卡拍方案、音效和文字都是我们写的。Steam 规则来自 Steamworks 官方文档（2026-10-28 核对）。

## 搭配

- `steam-launch-check`：上架时间线、退款窗口、AI 披露和上架后复盘
- `ccgs-launch-checklist`：各平台上线清单
- `web-audio-sfx-synth`：游戏里的音效
