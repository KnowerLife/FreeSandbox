## 这个 skill 做什么

把 Godot 4 项目导出成可发布的版本：安装导出模板、配置预设、命令行无头导出（适合 CI）、只导出数据包或补丁、Web/安卓/苹果平台的要求、运行时判断构建类型，以及导出后哪些路径可写。

## 什么时候用

- 第一次导出 Windows、Linux、Web 版本
- 在 CI 里自动导出
- 导出后黑屏、找不到模板、存档写不进去

## 怎么装

下载本页的 ZIP，把 `godot-export/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程，`export_presets.cfg` 里有 Linux、Linux Demo（自定义特性 demo）和 Web（不开线程）三个预设；`main.gd` 打印构建信息并测试 user:// 和 res:// 能不能写。

## 我们怎么测的

用官方 4.7.2 导出模板真实导出并运行，共 18 项检查：命令行导出 Linux、Web、debug、数据包和补丁都成功；预设名大小写不对会失败；Web 不开线程时用的就是无线程引擎，不需要 COOP/COEP 头；发布版有 template 特性、没有 editor；demo 特性只在 demo 预设里；.txt 只有加了导出过滤才会打进去。实测发现两点和 skill 写法不同：一是 Godot 4 会把 .json 当资源导入，不加过滤也会导出；二是官方模板不支持 `--main-pack`，单独导出的 .pck 要和可执行文件同名才会加载。另外 res:// 在安装目录只读时写不进去，但 .pck 和可执行文件分开时，写入会落到可执行文件旁边，所以存档一定要用 user://。结果在 `gameskill/test-report.json`。

## 搭配

- `performance-optimization`：导出前做性能检查
- `ccgs-launch-checklist`：上线前的整体检查表
- `godot-gdscript-headless-testing`：在 CI 里跑无头测试
