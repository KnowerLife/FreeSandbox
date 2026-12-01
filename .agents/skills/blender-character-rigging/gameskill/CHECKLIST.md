# Blender Character Rigging: self-check / 自检清单

- [ ] 每个顶点最多 4 个影响，权重归一化，低于 0.01 的去掉 / At most 4 influences per vertex, normalized, drop weights below 0.01
- [ ] 关节处权重平滑过渡，约 1–2 圈边，不要硬切 1/0 / smooth falloff across joints over ~1–2 edge loops, no hard 1/0 cut
- [ ] 只给 DEF 骨加权，不要权重到控制骨或 MCH 骨 / weight only to DEF bones, never control or MCH bones
- [ ] 骨架物体 scale 为 1、rotation 为 0，蒙皮前先应用 / armature object scale 1 and rotation 0, apply before skinning
- [ ] 镜像骨用 .L/.R 后缀且 roll 镜像一致 / mirrored bones use .L/.R suffixes with mirrored roll
