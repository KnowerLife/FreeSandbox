# Blender Animation: self-check / 自检清单

- [ ] 一个片段一个 action，命名 `<Rig>_<Clip>` 或 `<Clip>`，加 fake user / One action per clip, named `<Rig>_<Clip>` or `<Clip>`, with a fake user
- [ ] 循环动画首尾帧相同，CYCLES 修改器不导出，要烘焙 / loop first and last frames identical; CYCLES modifier doesn't export, bake it
- [ ] 游戏骨骼用 QUATERNION，不要混用旋转模式 / game bones use QUATERNION, don't mix rotation modes
- [ ] 先 scene.frame_set(f) 再设 pb.matrix 并打关键帧 / call scene.frame_set(f) before setting pb.matrix and keyframing
- [ ] 烘焙后静音目标约束，否则会盖掉关键帧 / mute target constraints after bake or they override the keys
