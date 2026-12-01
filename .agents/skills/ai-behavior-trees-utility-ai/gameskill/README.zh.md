## 这个 skill 做什么

教 agent 写一套可复用的行为树运行时（黑板、条件和动作叶子、顺序/选择/并行组合、装饰器）和效用 AI（响应曲线、考量因素、动作评分与选择），以及两者混用：行为树决定“要不要打”，效用 AI 决定“怎么打”。代码是 C#，Unity 和 Godot C# 都能用。

## 什么时候用

- 敌人或 NPC 的决策超出了简单状态机
- 需要可打断、可复用的 AI 行为
- 想让 NPC 按需求（饿、累、孤独）自己选择做什么

## 怎么装

下载本页的 ZIP，把 `ai-behavior-trees-utility-ai/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 .NET 8 控制台项目：`extract.py` 把 skill 参考文件里的 22 段 C# 原样拷出来编译，`Shims.cs` 补上 Unity 的 Vector2 等少量类型，`Program.cs` 是测试。

## 我们怎么测的

用 .NET 8 编译并运行 skill 自己的代码，28 项检查全部通过：黑板类型安全；顺序和选择节点能从 Running 的子节点继续；响应式选择和响应式顺序会打断并 Reset 低优先级分支；并行策略、取反、强制成功、重复、等待都正确；冷却在分支 Reset 后仍然有效；巡逻守卫看到玩家后追上去，2 秒内按 0.8 秒冷却攻击 2–3 次；曲线端点、S 曲线中点、反向区间、补偿都正确；村民饿了吃饭、夜里累了睡觉；惯性让分数小幅下降时不切换；softmax 偏向高分但不总选它，温度极小也不溢出；混合树近身用近战、10 米外用远程。结果在 `gameskill/test-report.json`。

## 搭配

- `game-ai`：先决定用状态机、行为树还是转向行为
- `level-design`：按关卡节奏安排敌人
- `physics-tuning`：AI 移动要和物理步长一致
