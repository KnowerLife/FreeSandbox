# Blender Core: self-check / 自检清单

- [ ] 用数据 API，不用 operator 建网格 / Data API over operators
- [ ] operator 必须用时套 temp_override 并检查 FINISHED / Wrap operators in temp_override and check FINISHED
- [ ] 按 type 找节点，不按名字 / Find nodes by type, not name
- [ ] 动态枚举放进 try/except，报错会列出合法值 / Assign dynamic enums in try/except
- [ ] 改完先 view_layer.update() 再读 matrix_world / Call view_layer.update() before reading matrix_world
