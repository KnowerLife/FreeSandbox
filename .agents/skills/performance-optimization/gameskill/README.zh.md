## 这个 skill 做什么

游戏性能优化方法：把“卡”换算成帧预算（毫秒）、先用分析器测量、分清 CPU 还是 GPU 瓶颈、用对象池避免频繁创建销毁、减少 draw call、消除每帧的内存分配。覆盖 Godot 4.7、Unity 6.3 和 Unreal 5.8 的工具。

## 什么时候用

- 游戏掉帧、卡顿或周期性顿一下
- 不知道该从哪里开始优化
- 上线前定性能预算

## 怎么装

下载本页的 ZIP，把 `performance-optimization/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`budget.gd` 是帧预算计算，`pool.gd` 是 skill 的对象池，`busy.gd` 用来校验分析器读数，测试里对比了共享贴图、独立材质和 MultiMesh 的 draw call。

## 我们怎么测的

在 Godot 4.7.2（xvfb + OpenGL 3）下跑 10 项检查：60/30/120 FPS 的预算是 16.67/33.3/8.33 毫秒，超预算的子系统能被标出；`Performance.get_monitor(TIME_PROCESS)` 的单位确实是秒（监视器约每秒刷新一次，读数要等一会儿）；对象池 5000 次取用没有新建任何节点，比每次实例化再释放快约 6 倍；200 个共享贴图的精灵只要 1 次 draw call，每个用独立贴图和材质时变成 200 次；1000 个 MultiMesh 实例 1 次 draw call。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-export`：用发布版测性能
- `ccgs-launch-checklist`：上线前的性能检查
- `godot-shaders`：着色器的开销
