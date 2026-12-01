## 这个 skill 做什么

游戏 UI 的布局和交互：用锚点和容器适配各种分辨率、按参考分辨率缩放、避开手机刘海、手柄和键盘焦点导航、事件驱动的 HUD、可读的字号，以及界面栈。示例用 Godot 4.7，也写了 Unity 6.3 的做法。

## 什么时候用

- HUD 在别的分辨率或超宽屏上错位
- 菜单用手柄操作不了
- 手机上 HUD 被刘海挡住

## 怎么装

下载本页的 ZIP，把 `game-ui-ux/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：参考分辨率 1920×1080、canvas_items + expand；左上角分数、右上角心形（HBoxContainer）、底部血条、居中菜单；`safe_area.gd` 把 skill 的安全区计算拆成可测的函数。

## 我们怎么测的

在 Godot 4.7.2（xvfb 真窗口）下跑 15 项检查：16:9 窗口显示 1920×1080 参考画面，超宽屏 2560×1080 只加宽、高度不变；心形始终贴右边缘，分数在左上角，菜单居中；容器把 5 颗心按 40 像素间距排好；模拟刘海手机时上边距 43、下边距 31，桌面边距为 0；菜单打开时有焦点，按 ui_down 移到 Settings；界面栈能正确返回；HUD 不变化时不做任何工作，受伤信号一次更新血条和心形；默认字号满足 PC 1080p 18 像素的下限。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-ui-integration`：把设计稿落到 Godot UI
- GameSkill 的 game-ui-kit：现成的游戏 UI 组件
- `input-systems`：手柄和键盘输入
