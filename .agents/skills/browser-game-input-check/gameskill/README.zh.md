## 这个 skill 做什么

GameSkill 原创（MIT）。处理网页游戏的键盘输入：即插即用的 `input.js` 按物理键（event.code）绑定、忽略系统按键重复、阻止页面滚动、alt-tab 后释放按键、不丢快速点按、忽略输入框、不拦浏览器快捷键；配套的检查器在无界面 Chrome 里驱动游戏，15 项检查逐项输出 PASS / FAIL 和修法，包括固定步长下卡顿帧里按一次只执行一次。

## 什么时候用

- 任何带键盘操作的 HTML5 / canvas / WebGL 游戏，发布前或 agent 写完输入代码后
- alt-tab 后卡键、方向键滚动页面、AZERTY 键盘上 WASD 不能用
- 帧卡顿时跳跃或射击触发两次

## 怎么装

下载本页的 ZIP，把 `browser-game-input-check/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。检查器需要 Node 22 以上和 Chrome/Chromium；`input.js` 本身没有依赖。

## 最小示例

1. `node tools/input_check.mjs example/lantern-moth/index.html --count "window.__game.state().flares"`，输出 `15/15 passed`。
2. 对 `example/lantern-moth/broken.html` 再跑一次：8 项失败（键盘布局、同动作双键、失焦、快速点按两项、卡顿帧、输入框、页面滚动），每项都有修法。

## 我们怎么测的

示例是我们自己做的小游戏「灯蛾」（Lantern Moth）：在夜晚的花园里飞，用光环抓萤火虫。`test/run_tests.mjs` 共 18 项检查，用 Node 22 和无界面 Chrome 跑：input.js 的 11 项单元测试；游戏 15/15；坏副本（naive-input.js、每显示帧调用一次 update）正好 8 个 FAIL 且每个都有修法；没有探针的页面只有探针一项失败、页面检查照常；会报错的页面判失败；不存在的文件退出码 2。连续多次运行结果一致。结果在 `gameskill/test-report.json`。

## 致谢

代码、示例游戏和文字都是我们自己的；input.js 和示例游戏的初稿由 DeepSeek 起草，经我们审查、修正和测试。

## 搭配

- `game-ui-de-ai`：游戏界面设计
- `web-audio-sfx-synth`：网页游戏音效
