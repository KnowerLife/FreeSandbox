# Godot Shaders: self-check / 自检清单

- [ ] 2D 着色器写 COLOR，3D 写 ALBEDO 和 EMISSION / canvas_item writes COLOR; spatial writes ALBEDO and EMISSION
- [ ] 颜色 uniform 都加了 source_color / Colour uniforms carry source_color
- [ ] 读屏幕用 hint_screen_texture，不用已删除的 SCREEN_TEXTURE / Screen reads use hint_screen_texture, not the removed SCREEN_TEXTURE
- [ ] 需要平铺或滚动的贴图加了 repeat_enable / Textures that tile or scroll have repeat_enable
- [ ] 不透明的 3D 着色器不碰 ALPHA / Opaque spatial shaders never touch ALPHA
