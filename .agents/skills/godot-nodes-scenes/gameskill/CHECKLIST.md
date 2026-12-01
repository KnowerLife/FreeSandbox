# Godot Nodes & Scenes: self-check / 自检清单

- [ ] 每个场景只做一件事，根节点有脚本和 @export 配置 / Each scene does one job; its root has a script with @export settings
- [ ] 运行时生成用 instantiate() + add_child()，没有用 Godot 3 的 instance() / Runtime spawns use instantiate() + add_child(), not Godot 3's instance()
- [ ] 深层节点用 %唯一名，可选节点用 get_node_or_null() / Deep nodes use %UniqueName; optional nodes use get_node_or_null()
- [ ] 删除节点用 queue_free()，之后的访问先用 is_instance_valid() 判断 / Nodes are removed with queue_free() and later access checks is_instance_valid()
- [ ] 改完场景后跑 scripts/check_godot_project.py，退出码为 0 / After editing scenes, scripts/check_godot_project.py exits 0
