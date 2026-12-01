## 这个 skill 做什么

这个 skill 讲 LÖVE（Love2D）11.5 游戏的基础结构：`love.load`/`love.update`/`love.draw` 回调循环、按 dt 的帧率无关移动、输入处理、画面状态栈，以及 `conf.lua` 和颜色 0–1 的写法。

## 什么时候用

- 用 Lua 和 LÖVE 11.x 开始写游戏，搭 `main.lua` 和 `conf.lua`
- 修移动速度随帧率变化、输入不响应、画面切换的问题
- 工作区里有调用 `love.*` 的 `main.lua`、`conf.lua` 或 `.love` 文件

## 怎么装

下载本页的 ZIP，把 `love2d-core/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/love2d-core/install.md

## 最小示例

`gameskill/examples/` 是一个 LÖVE 小游戏：`game/conf.lua`、`game/main.lua`、`game/player.lua`、`game/states.lua` 是游戏本体，`shot/conf.lua`、`shot/main.lua` 用来截图，`tests/main.lua` 是检查。

## 我们怎么测的

总分 31/31。在 LÖVE 11.5 无头模式下跑 19 项检查：30 帧和 120 帧一秒后移动距离一致；斜向移动做了归一化，不会更快；dt 上限为 0.1；玩家被限制在场地内；从标题进入游戏再返回标题正常；暂停压栈后游戏画面还在，出栈后恢复；暂停时更新被冻结；标题画面按 Esc 退出；余烬按种子生成，结果可复现；收集完进入结束画面；`conf.lua` 里 `t.version` 是 11.5；绘制颜色在 0–1 范围；`colorFromBytes` 转换正确；速度单位是像素每秒；暂停压在游戏之上；暂停能弹出；游戏结束后重开是全新一局；`main.lua` 定义了各个回调；Esc 通过 `love.event.quit` 退出。审查时修了三处：游戏结束画面在进入时把分数清零；按 Esc 只设了标记、从没真正退出（现在在 love.update 里调用 love.event.quit）；斜向测试被 dt 上限截断。截图由 LÖVE 自己的 captureScreenshot 保存。结果在 `gameskill/test-report.json`。

## 搭配

- `pygame-core`：同样的主循环概念在 pygame 里的写法
- `game-feel`：手感和反馈
- `input-systems`：可重绑定的多设备输入
