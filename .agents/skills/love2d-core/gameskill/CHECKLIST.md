# LÖVE (Love2D) Core: self-check / 自检清单

- [ ] 所有移动都乘 dt，速度按像素每秒算 / Scale every movement by dt; speed is in pixels per second
- [ ] `love.conf` 必须放在 `conf.lua`，放 `main.lua` 里不会生效 / Put love.conf in conf.lua; in main.lua it never runs
- [ ] 11.x 颜色是 0–1，旧代码的 0–255 要用 `love.math.colorFromBytes` / Colors are 0–1 in 11.x; use `love.math.colorFromBytes` for byte values
- [ ] `setColor` 是全局的，画文字和图片前重置成 `(1,1,1)` / Color state is global: reset setColor to (1,1,1) before text and images
- [ ] 按住键只触发一次 `love.keypressed`，需要重复就调 `setKeyRepeat(true)` / Held keys fire `love.keypressed` once; call `setKeyRepeat(true)` if you need repeats
