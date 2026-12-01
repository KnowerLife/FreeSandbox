# Godot 2D Movement: self-check / 自检清单

- [ ] 角色用 CharacterBody2D，并带 CollisionShape2D / Uses CharacterBody2D with a CollisionShape2D
- [ ] 先设 velocity 再调用无参数的 move_and_slide()，没有乘 delta / Sets velocity, then calls move_and_slide() with no arguments and no extra delta
- [ ] 移动代码写在 _physics_process 里 / Movement runs in _physics_process
- [ ] 落地后 is_on_floor() 为 true，只有落地或土狼时间内才能跳 / is_on_floor() is true after landing; jumps only when grounded or within coyote time
- [ ] 俯视角用 MOTION_MODE_FLOATING，斜向速度不超过设定速度 / Top-down uses MOTION_MODE_FLOATING and diagonal speed stays at the set speed
