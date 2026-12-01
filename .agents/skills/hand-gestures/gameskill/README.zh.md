## 这个 skill 做什么

用 hand-gesture-kit（基于 Google MediaPipe）给网页游戏和网页应用加摄像头手势控制：17 种手势姿态（握拳、指向、点赞、捏合等）、动作（挥动、画圈、轻点、抛出）、双手拍手和缩放，带鼠标备用操作，还有"合成手"，不用摄像头也能测试。附带一个完整的 three.js 起步游戏（`?bot=1` 自动玩家、测试、截图工具）和 Google 的手部模型，安装时不需要再下载。

## 什么时候用

- 做用摄像头手势操作的网页游戏：握拳抓取、指向瞄准、挥手闪避
- 给已有网页加手势快捷操作
- 不开摄像头测试手势游戏：合成手驱动真实的手势引擎

## 怎么装

下载本页 ZIP，把 `hand-gestures/` 放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor）。做新游戏时：把 `upstream-support/templates/game` 复制成 `my-game`，把 `upstream-support/public/models/hand_landmarker.task` 复制到 `my-game/public/models/`，然后 `npm install && npm run dev`。需要 Node 20+。

## 最小示例

我们自己的小谜题《信号灯》：五盏港口灯排成一排，食指指向选灯，握拳点亮或熄灭，向左挥手全部熄灭，点赞发出信号，灯的组合对了就过关。规则是一个纯函数，测试用合成手经过真实的 GestureEngine 来玩。

## 我们怎么测的

- 按 SKILL.md 从 ZIP 里的文件建起步游戏，`npm ci` 后原作者的 7 个测试和我们《信号灯》的 4 个测试全部通过（Node 22）；
- `npm run build` 用随包模型，不从 Google 下载；产物里有模型和 wasm；
- 无头 Chrome 里 `?bot=1` 玩一局有得分；用 Chrome 的虚拟摄像头点"Use my camera"，模型从游戏自己的服务器加载、进入摄像头模式，没有页面错误，也没有对外请求。
- 没有用真人手部视频测识别准确度。

## GameSkill 的改动

原作者的步骤用 `npx degit` 从 GitHub 拉起步游戏和工具包，用 `curl` 从 Google 存储下载模型。我们把这些文件打包进 `upstream-support/`（模型原样，附 Apache-2.0 声明），并把 SKILL.md、AGENTS.md、MAKING-A-GAME.md 里的步骤改成从包内复制。详见 ZIP 里的 CHANGES.md。
