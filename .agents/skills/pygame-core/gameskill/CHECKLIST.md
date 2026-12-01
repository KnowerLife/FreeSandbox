# Pygame Core: self-check / 自检清单

- [ ] 移动乘以 dt（秒），不按帧算 / Movement scales by dt in seconds, not per frame
- [ ] 位置用浮点 Vector2 存，Rect 只用来画和碰撞 / Keep a float position; the Rect is for drawing and collision
- [ ] dt 有上限，卡顿后不会瞬移 / dt is capped so a stall does not teleport sprites
- [ ] set_mode 之后再 convert() / convert_alpha() / Call convert() or convert_alpha() after set_mode
- [ ] 移除精灵用 kill()，从所有 Group 中删掉 / Remove sprites with kill(), which leaves every group
