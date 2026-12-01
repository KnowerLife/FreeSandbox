# Godot 3D Essentials: self-check / 自检清单

- [ ] 位置用 global_position，旋转用 rotate_y 或 look_at，别把局部和全局混用 / Use global_position and rotate_y/look_at; don't mix local and global transforms
- [ ] 场景发黑先查有没有灯和环境光 / Black scene: check lights and ambient first
- [ ] 没有 Camera3D 是 current 就什么都不显示 / Nothing renders without a current Camera3D
- [ ] look_at 目标等于自身位置会报错，留个偏移 / look_at errors when target equals position; keep an offset
- [ ] GridMap 没设 MeshLibrary 就摆不出东西 / GridMap places nothing without a MeshLibrary
