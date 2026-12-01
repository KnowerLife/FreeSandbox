# 2D Platformer: self-check / 自检清单

- [ ] 重力和起跳速度由跳高和到顶时间推出来，不手调 / Gravity and jump velocity come from jump height and time to apex
- [ ] 土狼时间和跳跃缓冲各有自己的计时器 / Coyote time and the jump buffer have their own timers
- [ ] 松开跳跃键时截短上升 / Releasing jump cuts the rise
- [ ] 贴墙下滑限制最大下落速度 / Wall slide caps the fall speed
- [ ] 加速度按每秒算，乘以时间步长 / Accelerations are per second and scale by delta
