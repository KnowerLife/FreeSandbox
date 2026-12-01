# Blender Facial Shape Keys: self-check / 自检清单

- [ ] 形态键是相对 Basis 的增量，建键后不要改 Basis 拓扑 / Shapes are deltas from Basis; never change Basis topology after creating keys
- [ ] 按规范大小写命名，如 `eyeBlinkLeft`，引擎按名字映射 / Name exactly per spec, case-sensitive; engines map by name
- [ ] 范围 0–1，只有相对键能导出 / Range 0–1; only relative keys export
- [ ] 有形态键的网格不能直接应用修改器，用 `modifier_apply_as_shapekey` 或先应用 / Applying modifiers on a mesh with shape keys fails; use `modifier_apply_as_shapekey` or apply first
- [ ] 驱动器变量用 Key 的 ID（`ob.data.shape_keys`），不是网格 / Driver variables on shape keys use the Key ID, not the mesh
