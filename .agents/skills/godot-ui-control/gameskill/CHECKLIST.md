# Godot UI (Control Nodes): self-check / 自检清单

- [ ] 界面用 Control 节点，不放在 Node2D 下面 / UI is built from Control nodes, not parented under Node2D
- [ ] 用锚点预设（如 set_anchors_and_offsets_preset）适配窗口，而不是写死像素 / Uses anchor presets (e.g. set_anchors_and_offsets_preset) to adapt to the window, not fixed pixels
- [ ] Container 的子节点不手动设置 position 或锚点，用 size_flags 控制伸缩 / Children of a Container don't set their own position or anchors; size_flags control stretching
- [ ] 风格放在顶层 Theme 里，单个节点的 add_theme_*_override 只用于例外 / Styling lives in a top-level Theme; per-node add_theme_*_override only for exceptions
- [ ] 启动时有控件 grab_focus()，按钮 focus_mode 为 FOCUS_ALL，方向键能走完所有按钮 / A control grabs focus at start, buttons use FOCUS_ALL, and arrow keys reach every button
