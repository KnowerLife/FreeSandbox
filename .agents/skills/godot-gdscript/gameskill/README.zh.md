## 这个 skill 做什么

这个 skill 讲 Godot 4.7 的 GDScript 2.0：静态类型、节点生命周期（_ready/_process/_physics_process）、@export/@onready/@tool 注解、信号和 await 异步流程，也包括 3.x 到 4.x 的写法迁移。

## 什么时候用

- 写或改 .gd 脚本：变量、函数、class_name、@export、@onready、连接信号
- 用 await 等信号或计时器，而不是轮询
- 把 Godot 3.x 脚本迁到 4.x，脚本解析不过时

## 怎么装

下载本页的 ZIP，把 `godot-gdscript/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-gdscript/install.md

## 最小示例

`gameskill/examples/` 是一个小游戏：`vitals.gd` 管血量、受伤和死亡信号，`wave.gd` 管刷怪，`main.gd` 和 `main.tscn` 把它们接起来；`tests/run_tests.gd` 是检查，`tests/screenshot.gd` 出截图。

## 我们怎么测的

总分 30/30。在 Godot 4.7.2 无头模式下跑 18 项检查：信号发出后能收到；血量用 maxi 夹到 0，治疗不超过上限；死亡信号只发一次；受伤后状态正确；整数除法 5/2 得 2 的坑被验证；类型化数组和类型化字典能存能取；filter 用 lambda 过滤；同种子随机结果一致；刷怪数量对；kind 名字对；字典 get 带默认值；setter 里不再发信号；await 信号能恢复；@onready 在进树后才有值；实例有效；lambda 按值捕获局部变量。审查时修了三处测试：死亡信号测试用了已经死掉的对象；filter 测试的节点没进场景树；初稿以为 lambda 能改外面的 int，实际上 GDScript 的 lambda 按值捕获局部变量，我们把检查改成验证这一点，并演示用数组累加。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

GodotPrompter 套件里的 gdscript-patterns 和 gdscript-advanced 是成套的提示词模板；这个 skill 是独立的 GDScript 2 语言参考，只讲类型、信号、lambda 和 3.x 到 4.x 的变化。

## 搭配

- `godot-nodes-scenes`：场景树、实例化和 autoload 的问题交给它
- `godot-gdscript-headless-testing`：脚本写好后用无头模式跑检查
- `godot-prompter`：需要整套 GDScript 提示词模板时用它
