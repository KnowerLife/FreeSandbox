# Blender Game Optimization: self-check / 自检清单

- [ ] 先用 mesh_stats.py 对照目标平台预算，再动手减面 / Measures against the target platform budget with mesh_stats.py before reducing
- [ ] 按顺序减：隐藏面 → 平面上多余的循环边 → 过密的圆柱 → Decimate → 烘焙法线 / Reduces in order: hidden faces → extra loops on flat areas → over-segmented cylinders → Decimate → bake normals
- [ ] 每个资产 1–2 个材质，每多一个材质槽约多一个 draw call / 1–2 materials per asset; each extra material slot is roughly one more draw call
- [ ] LOD 每级面数减半，材质、轴心和包围盒保持一致 / Each LOD halves the triangles and keeps materials, pivot and bounds
- [ ] 运动物体用简单的碰撞体，不用渲染网格做物理 / Moving objects use simple collision proxies, never the render mesh
