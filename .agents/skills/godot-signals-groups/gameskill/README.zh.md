## 这个 skill 做什么

这个 skill 讲 Godot 4.7 里用信号和节点组做事件驱动的解耦：声明和发出自定义信号，用 Callable 连接（含 bind 和 one-shot），用组和 call_group 一次通知多个节点。也讲把 3.x 的 connect("sig", self, "method") 写法改成 4.x。

## 什么时候用

- 一个节点要告诉别的节点“发生了某事”，但不想持有对方的引用
- 要一次对所有同类节点做事，比如暂停所有敌人、保存所有检查点
- 把 3.x 的 connect("sig", self, "method") 改成 4.x 的 Callable 写法

## 怎么装

下载本页的 ZIP，把 `godot-signals-groups/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-signals-groups/install.md

## 最小示例

`gameskill/examples/` 里是一个小场景：`enemy.gd` 和 `pickup.gd` 发出信号，`main.gd` 连接并处理，`events.gd` 是信号总线，`main.tscn` 是场景。`tests/run_tests.gd` 是检查，`tests/screenshot.gd` 渲染截图。

## 我们怎么测的

总分 31/31。在 Godot 4.7.2 无头模式下跑 19 项检查：带类型的信号能发出值；connect 后 is_connected 为真；重复连接不会叠加；disconnect 后不再触发；one-shot 只触发一次并自动断开；bind 把额外参数追加在后面；deferred 连接不会同步执行，而是在下一帧执行；组的加入和移除；call_group 能设置属性，方法不存在时静默跳过；发出者被释放后连接被清理；监听者被释放后 emit 不报错；信号总线能送达；参数不匹配的处理器被干净地断开；get_first_node_in_group 和 set_group 可用。初稿在 SceneTree 脚本里调用 get_tree()，无法解析，已改为直接用 SceneTree。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

GodotPrompter 套件里自带事件总线，这个 skill 是单独讲信号、连接标志和组的。它不覆盖场景结构和实例化，也不讲信号语法基础，那些交给别的 skill。

## 搭配

- `godot-nodes-scenes`：场景结构和实例化，以及用 autoload 做全局事件总线
- `godot-gdscript`：信号和 await 的语法基础
- `godot-prompter`：GodotPrompter 套件里的事件总线做法
