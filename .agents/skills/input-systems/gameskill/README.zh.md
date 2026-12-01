## 这个 skill 做什么

帮 AI 搭好游戏的输入层：把按键映射成动作名、键盘手柄触屏多设备、摇杆死区、提前按键缓冲和土狼时间、改键（含冲突检测和保存）以及无障碍设置。描述与引擎无关，示例代码是 Godot 4.7，同时给出 Unity Input System 和 Unreal Enhanced Input 的对应写法。

## 什么时候用

- 做改键界面，要防止两个动作用同一个键
- 手柄摇杆漂移、斜向移动比直线快
- 跳跃“吞键”，想让操作更宽容
- 需要支持 AZERTY 等不同键盘布局

## 怎么装

下载本页的 ZIP，把 `input-systems/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`bindings.gd` 实现死区、改键、冲突检测、保存和恢复默认，`player.gd` 实现输入缓冲和土狼时间。屏幕左上角会列出当前绑定。

## 我们怎么测的

在 Godot 4.7.2 无头模式下跑 20 项检查：死区边界和斜向长度、按键重复和摇杆噪声不能被绑定、冲突改键被拒绝、改键后保存并在“重启”后读回、恢复默认、手柄绑定设备为 -1、提前按跳在落地时触发。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-2d-movement`：角色移动
- `save-systems`：把按键设置和存档放在一起管理
