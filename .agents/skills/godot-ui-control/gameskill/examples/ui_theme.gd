extends Object

static func build() -> Theme:
	var theme := Theme.new()
	theme.default_font_size = 18

	var button_normal := StyleBoxFlat.new()
	button_normal.bg_color = Color(0.16, 0.12, 0.22)
	button_normal.set_corner_radius_all(6)
	theme.set_stylebox("normal", "Button", button_normal)

	var button_focus := StyleBoxFlat.new()
	button_focus.set_border_width_all(3)
	button_focus.border_color = Color(1, 0.8, 0.2)
	button_focus.draw_center = false
	theme.set_stylebox("focus", "Button", button_focus)

	var panel_style := StyleBoxFlat.new()
	panel_style.bg_color = Color(0.08, 0.07, 0.12, 0.92)
	theme.set_stylebox("panel", "PanelContainer", panel_style)

	theme.set_color("font_color", "Button", Color(0.95, 0.85, 0.55))
	return theme
