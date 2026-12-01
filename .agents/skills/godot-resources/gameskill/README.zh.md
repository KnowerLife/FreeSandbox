## 这个 skill 做什么

这个 skill 讲 Godot 4.7 里用自定义 Resource 做数据驱动：用 class_name 加 @export 定义带类型的数据字段，存成 .tres/.res 文件，在 Inspector 里编辑，运行时用 ResourceLoader 加载、ResourceSaver 保存，以及实例和复制资源。

## 什么时候用

- 把物品、属性、敌人配置、对话行、关卡元数据做成数据资源
- 在 FileSystem 面板里新建和编辑 .tres 文件
- 写自定义 Resource 子类，或用 ResourceLoader/ResourceSaver 读写资源

## 怎么装

下载本页的 ZIP，把 `godot-resources/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-resources/install.md

## 最小示例

`gameskill/examples/` 里是几个自定义 Resource：`item_resource.gd`、`stats_resource.gd`、`creature_resource.gd`，`main.gd` 和 `main.tscn` 使用它们，`resource_lab.gd` 演示保存、加载和复制；`tests/run_tests.gd` 是检查，`tests/screenshot.gd` 渲染截图。

## 我们怎么测的

总分 33/33。在 Godot 4.7.2 无头模式下跑 21 项检查：新建 ItemResource 的默认值正确（item_defaults）；ResourceSaver 存到 user:// 成功（save_ok），再加载回来字段一致（load_roundtrip）；同一路径两次 load 拿到同一个对象（cache_reuse），带 CACHE_MODE_IGNORE 时拿到新对象（cache_ignore_fresh），带 CACHE_MODE_IGNORE 时字段值仍正确（cache_ignore_values）；duplicate(true) 后改副本不影响原资源（duplicate_isolated），模板文件本身没被改（duplicate_template_untouched）；把同一个 .tres 赋给两个节点再改其中一个，另一个也跟着变（shared_reference_pitfall）；duplicate(true) 会复制内嵌的子资源（deep_copy_embedded）；CreatureResource 保存后加载正常（creature_save）；Array[ItemResource] 的长度和元素类型正确（typed_array_size、typed_array_elem）；resource_local_to_scene 标志生效（local_to_scene_flag）；ResourceLoader.exists 对不存在的路径返回 false（exists_missing），load 不存在的路径返回 null（load_missing_null）；加载后 resource_path 指向原文件（resource_path）；浅复制时数组仍是共享的（shallow_shares_array）；StringName 类型的 id 保存加载后仍是 StringName（stringname_id）；StatsResource 默认值正确（stats_defaults）；CreatureResource 的类型字段正确（creature_type）。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

GodotPrompter 的 kit 里也包含 resource-pattern 参考，但这里专门讲自定义 Resource 数据。站内的 save-systems 管存档文件，这里管静态数据资源和 .tres 的保存加载往返。重点还包括资源按引用共享这个坑：同一个 .tres 赋给多个节点时是同一个对象。

## 搭配

- `save-systems`：保存玩家运行时进度，和静态数据资源分开
- `godot-nodes-scenes`：节点和场景结构，不是资源数据
- `godot-prompter`：它的 kit 里也有一份 resource-pattern 参考
