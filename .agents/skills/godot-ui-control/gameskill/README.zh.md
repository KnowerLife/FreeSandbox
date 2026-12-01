## 这个 skill 做什么

让 AI 用 Godot 4.7 的 Control 节点做界面：用 anchors 和 offsets 做自适应布局，用 VBox/HBox/Grid/Margin 等 Container 自动排版，用 Theme 资源统一风格，再接好键盘和手柄的焦点导航。

## 什么时候用

- 做 HUD、主菜单、暂停菜单、设置页、背包等界面
- 界面不跟着窗口缩放，或者按钮在 Container 里摆不到想要的位置
- 手柄或键盘按方向键没反应，焦点丢了

## 怎么装

下载本页的 ZIP，把 `godot-ui-control/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

ZIP 里的 `gameskill/examples/` 是一个 Godot 4.7 小工程「Lantern Keep」主菜单：居中的面板、MarginContainer 加 VBoxContainer 排版、音量滑条、右上角金币数，主题在代码里生成，方向键在按钮间循环，获得焦点的按钮用 4.7 的 offset transform 轻微放大。用 Godot 4.7 打开 `project.godot` 直接运行。

## 我们怎么测的

在 Godot 4.7.2 无头模式下跑 14 项检查：全屏锚点、面板居中、Container 间距 10 像素、Margin 16 像素、size flags 让滑条占满剩余宽度、Theme 字号和颜色被继承、初始焦点、真实 `ui_down` 输入按顺序移动焦点并循环、放大窗口后面板仍居中且金币数贴住右上角、按钮和滑条信号、焦点放大不改 Container 排版、背景不吞点击、没有 Godot 3 的 `rect_*` 写法；再用 OpenGL 渲染一张截图。结果在 `gameskill/test-report.json`。

## 搭配

- `game-ui-ux`：跨引擎的界面和交互原则
- `godot-ui-integration`：把界面接到游戏逻辑上
- GameSkill 的 game-ui-kit：现成的菜单和 HUD 组件
