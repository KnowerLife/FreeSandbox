# Godot Resources: self-check / 自检清单

- [ ] 资源按引用共享，运行时改数据前先 duplicate(true) / resources are shared by reference; duplicate(true) before mutating at runtime
- [ ] duplicate(true) 只复制内嵌子资源，独立 .tres 仍共享，需要时用 duplicate_deep(Resource.DEEP_DUPLICATE_ALL) / duplicate(true) only copies embedded sub-resources; use duplicate_deep for separate .tres
- [ ] 没有 class_name 就不会出现在 New Resource 对话框和 @export 类型里 / no class_name means it won't show in the New Resource dialog or as an @export type
- [ ] 导出的游戏里 res:// 只读，运行时数据写 user:// / res:// is read-only in exported games; write runtime data to user://
- [ ] Resource 只存数据不存节点，引用场景用 PackedScene；load 前先 ResourceLoader.exists / resources hold data not nodes; use PackedScene for scenes and check ResourceLoader.exists before load
