## 这个 skill 做什么

把一段十几秒的游戏实机视频（视频模型生成的或你自己做的）当作设计文档：先逐帧研究它的画面、调色板、镜头和那一个核心玩法，再用 Three.js 做成一个能玩的网页游戏，最后用「视频和游戏同一时刻的对比图」和「脚本键盘试玩录像」来证明做到了。作者原本让所有素材都用 fal 生成（付费）；GameSkill 加了一行说明：没有 FAL_KEY 时用代码做素材，并如实告诉用户。

## 什么时候用

- 有一段 AI 生成的游戏概念视频，想把它变成能玩的网页游戏
- 想用「对比图」而不是形容词来检查游戏画面像不像目标
- 想让 agent 自己用键盘试玩、录像，找出卡住、掉落、没事干的几秒

## 怎么装

下载本页的 ZIP，把 `video-to-game/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。需要 Python 3.9+、ffmpeg，录像要 Node 18+ 和 Chromium 内核浏览器。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/video-to-game/install.md

## 最小示例

`gameskill/examples/` 是我们自己的原创概念「灯笼滑翔」：一个纸灯笼沿着夜晚的山谷往前飘，一直在慢慢下沉，只有飘到发光的暖气口上方才会被热气托起来；用左右键在气口之间转向，顺路收集挂在热气里的光点，最后穿过尽头的灯笼门。我们先用代码渲染了一段 12 秒的概念视频（代替视频模型，没有用任何现有游戏），再按 skill 的流程走：`study_video.py` 出帧、拼图和调色板，游戏的调色板直接取自测出来的颜色；用 `templates/game.html` 搭游戏（three.js r160 从 npm 装到本地 `vendor/`，素材全部由代码生成）；`play.mjs` 按 `window.__game` 的状态用键盘转向；`record_play.mjs` 录 14 秒试玩，`best_window.py` 找出最热闹的 4 秒，`side_by_side.py` 在 2、6.3、9 秒出三组对比图。`game/README.md` 照 skill 第 7 步写了玩法、操作、素材来源（fal 调用 0 次）和与视频不同的地方。

## 我们怎么测的

全部用 skill 自带的脚本跑：视频研究出 48 帧、拼图、调色板，没有误判镜头切换；游戏的天空、雾、地面和山的颜色都和测出来的调色板一致，暖光保持视频里的橙色。游戏页面：没有 `?autostart` 时停在标题页，屏幕上只有标题和一行操作说明；`window.__game` 按约定提供状态；同一个种子开两次山谷一样，换种子就不一样；加载时 0 个控制台错误。试玩录像：13.8 秒，0 个控制台错误，测试机上无界面 Chrome 约 60 fps；灯笼穿过了终点门，最低也在 3 米以上（没有掉下来），8 个气口全接住，收集到光点，每个采样都在移动（没有空白秒）。三组对比图都生成，并逐组量了亮度和暖光占比。fal 那一步要付费账号，我们没有测，也不默认使用。结果在 `gameskill/test-report.json`。

我们为 GameSkill 版在 SKILL.md 里加了两句说明，都写在 CHANGES.md：没有 FAL_KEY 时用代码做素材并如实说明；提示词文件在 `upstream-support/prompts/` 里。

## 关于复刻

skill 自己的规则就要求「只做原创世界」。不要写「复刻某某游戏」，写「做一个某类型的游戏」加一个核心动作，比如「一个在灯柱之间滑翔的游戏」。

## 案例：视频转连招

有人分享过「用视频模型生成招式短片，切成连招做格斗游戏」，也是同一思路：视频只当设计稿和动作参考，游戏里的动作、判定和手感由代码实现，并用对比图检查。

## 搭配

- `one-sentence-to-game`：一句话直接做游戏
- `playtesting`：系统化的试玩和反馈
- `threejs-game-skills`：Three.js 游戏的更多做法
