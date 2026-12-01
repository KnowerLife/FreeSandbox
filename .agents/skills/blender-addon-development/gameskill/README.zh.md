## 这个 skill 做什么

这个 skill 讲怎么把 Blender 5.2 插件写成 extension：blender_manifest.toml、operator/panel/menu/property group/preferences、5.0 之后的 bpy.props 规则、undo/redo、modal 和 timer、gpu 绘制（不用 bgl）、打包 Python wheel、命令行 validate/build/install、无头测试，以及发布到 extensions 平台。

## 什么时候用

- 新建或修 Blender 插件、工具或 UI
- 把旧插件改成 extension 格式（manifest、相对导入、去掉 bl_info）
- 用命令行 validate/build/install 并在无头模式下测插件

## 怎么装

下载本页的 ZIP，把 `blender-addon-development/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/blender-addon-development/install.md

## 最小示例

`gameskill/examples/` 里是一个叫 my_tool 的插件：`tests/build_scene.py` 建场景并存成 `out/test.blend`，`tests/run_tests.py` 跑检查，`tests/inspect.py` 检查插件，`tests/screenshot.py` 出截图；构建产物是 `out/dist/my_tool-1.0.0.zip`，安装后在 `out/user/extensions/user_default/my_tool/` 下。

## 我们怎么测的

总分 45/45。在 Blender 5.2 无头模式下跑 36 项检查：先建场景并存成 `out/test.blend`，场景里有 Lantern 和 Moth_Body，还有 LanternBob action；模板带 manifest、`__init__.py`、operators、ui，manifest 声明 id、name、tagline、maintainer、version、license、blender_version_min，id 是小写加下划线，license 是 SPDX GPL-3.0-or-later，tagline 结尾没有句号；extension validate 通过，build 出 zip，install-file 成功；插件在进程内注册、干净注销，operator 返回 FINISHED 并移动了选中的物体；`__init__` 用相对导入、没有 bl_info，preferences 的 bl_idname 用 `__package__`，operator 声明 REGISTER+UNDO 并定义 poll()，注销时按类顺序倒着来，菜单加上又移除，Scene 上有 PointerProperty(type=PG) 且注销时删掉；导入时没有网络或文件访问，没有 import bgl，没有私有内置模块；最后退出码 0、没有脚本错误，渲染出 screenshot.png，自检清单至少 3 条。结果在 `gameskill/test-report.json`。

## 搭配

- `blender-core`：插件的执行模型和 bpy 基础
- `blender-asset-qa`：检查场景和资产
- `blender-export-pipelines`：导出流程
