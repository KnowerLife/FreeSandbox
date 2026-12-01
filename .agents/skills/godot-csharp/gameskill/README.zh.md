## 这个 skill 做什么

这个 skill 讲在 Godot 4.7 里用 C#/.NET 写游戏代码：partial 类继承节点、PascalCase 生命周期方法（_Ready/_Process/_PhysicsProcess）、[Export] 字段、[Signal] 委托当 C# 事件、GetNode<T> 类型安全取节点，以及 C# 和 GDScript 互相调用。需要 Godot .NET 版和 .NET 8 SDK。

## 什么时候用

- 用 C#（.cs 和 .csproj）写 Godot 游戏代码
- 把 GDScript 的写法翻成 C#
- 把 Godot 信号接成 C# 事件

## 怎么装

下载本页的 ZIP，把 `godot-csharp/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-csharp/install.md

## 最小示例

`gameskill/examples/` 是一个 C# 小项目：`Beacon.cs` 和 `Health.cs` 是节点脚本，`Main.cs` 负责生成和计时，`spawner.gd` 是 GDScript 节点，场景是 `beacon.tscn` 和 `main.tscn`。测试在 `tests/TestRunner.cs`，场景是 `tests/test_runner.tscn`，截图用 `tests/screenshot.gd`。

## 我们怎么测的

总分 28/28。在 Godot 4.7.2 无头模式下跑 16 项检查：`export_default` 看 [Export] 字段的默认值；`getnode_typed` 看 GetNode<T> 取到正确类型；`damage_emits` 和 `damage_clamps` 看受伤时发信号且血量不低于 0；`died_once` 看死亡信号只发一次；`disconnect_stops` 看断开订阅后不再收到信号；`instance_beacon` 看实例化场景并加进树；`process_accum` 和 `accum_is_float` 看 _Process 里按 delta 累加且用浮点；`gdscript_call` 和 `gdscript_signal` 看 C# 调 GDScript 方法和接 GDScript 信号；`signalname_const` 和 `methodname_const` 看用生成的 SignalName/MethodName 常量；`freed_invalid` 看释放后的对象被正确判为无效；`vector_math` 和 `mathf_clamp` 看 Vector2 是结构体要改副本、以及 Mathf.Clamp 的用法。用 Godot 4.7.2 .NET 版和 .NET 8 SDK，先 dotnet build 再无头运行 C# 的测试场景。审查时修了死亡信号测试（初稿用了已经死掉的对象）。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

GodotPrompter 套件里包含 csharp-godot 和 csharp-signals；这个是单独一个 skill，不依赖套件。这里用真实的 Godot .NET 版跑测试，不是只给写法。

## 搭配

- `godot-nodes-scenes`：场景和节点结构
- `godot-gdscript-headless-testing`：GDScript 的无头测试
- `godot-prompter`：GodotPrompter 套件里的相关 skill
