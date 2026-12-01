## 这个 skill 做什么

让 agent「听」声音：给候选音效按描述打分排序、在长录音里找干净的片段、判断是真实录音还是代码合成、检查每个击打声是否落在画面切点上，还能从 252 个代码生成的音效里直接渲染 WAV。全部在 CPU 上本地运行，用两个开源音频模型（约 1.1 GB，只下载一次），不需要 API 密钥。

## 什么时候用

- 从一堆候选里给游戏挑音效
- 检查预告片或过场：每个击打是否对上切点、响度多少
- 判断下载来的音效是真实录音还是廉价合成

## 怎么装

下载本页 ZIP，把 `earshot/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`。然后按 SKILL.md 的 Setup 做一次：建虚拟环境、装 torch CPU 版、`pip install` ZIP 里的 `upstream-support/` 文件夹。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/earshot/install.md

## 最小示例

原创的「灯笼点亮」镜头：从音效库渲染四个候选（小铃、轻点击、重拳、水滴），用 earshot 按「明亮的小铃声」和「沉重的拳击」排序，再把铃声放进 3 秒的视频里，灯笼在 1.0 秒亮起：声音在 1.0 秒时 earshot 报告「切点 +2 ms OK」，挪到 1.3 秒时报告这个切点没有声音。

## 我们怎么测的

总分 27/27，结果在 `gameskill/test-report.json`。在 Linux CPU 上用 ZIP 自带的 earshot 0.4.0（torch 2.15 CPU、transformers 5、ffmpeg 7），模型下载一次后全程断网（EARSHOT_OFFLINE=1）。doctor 无问题、两个模型都在缓存里、没用 GPU；音效库 252 个、其中 15 个拟合自 CC0 录音；渲染四个候选后 sfx check 都干净；「明亮的小铃声」排序第一是铃声，「沉重的拳击」第一是拳击（z ≥ 3）；find 在 4 秒噪声里找到 2.0 秒处的铃声；realness 把 880 Hz 衰减正弦波判为代码合成；timeline 在灯笼 1.0 秒亮起的切点上报告铃声在一帧以内，铃声晚 300 ms 时报告这个切点没有声音；sheet 画出同步图（本页截图）。整套约 40 秒。没测：MCP 服务、forge 迭代、可选的 Gemini llm 命令（要上传音频和密钥）。原仓库的 pytest 套件没有跑。

## 和原仓库的区别

原仓库里的 skill 让你 `pip install -e` 整个仓库。GameSkill 的 ZIP 把同一版本的 earshot Python 包放在 `upstream-support/` 里，Setup 改成在虚拟环境里普通安装（模型缓存放在 `~/.cache/earshot`，不会写进 skills 文件夹）；SKILL.md 里指向仓库 docs、eval 和 real-sound skill 的路径改成固定版本的 GitHub 链接。代码没有改动。
