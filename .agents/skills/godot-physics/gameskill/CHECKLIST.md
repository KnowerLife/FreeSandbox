# Godot Physics: self-check / 自检清单

- [ ] 层是“我是什么”，遮罩是“我找什么”，A 要发现 B，B 的层必须在 A 的遮罩里 / Layer = what I am, mask = what I look for
- [ ] 不要直接改 RigidBody 的 position，用冲量、力或 linear_velocity / Never set position on a RigidBody; use impulses, forces or linear_velocity
- [ ] Area 要检测别人得开 monitoring，要被别人检测得开 monitorable / Area needs monitoring to detect and monitorable to be detected
- [ ] 射线在 _physics_process 里读，移动后同一帧要 force_raycast_update() / Read rays in _physics_process; call force_raycast_update() after moving
- [ ] intersect_ray 排除自身要传 RID 数组：query.exclude = [self.get_rid()] / Exclude self with an Array[RID], not nodes
