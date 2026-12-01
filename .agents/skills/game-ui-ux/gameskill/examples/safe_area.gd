# Pattern 3 from the skill, with the margin maths split out so it can be
# checked against a phone-sized notch on a desktop machine.
class_name SafeArea

static func margins(safe: Rect2, win: Rect2, ui_size: Vector2) -> Dictionary:
	var inner := safe.intersection(win)
	var to_ui := ui_size / win.size
	return {
		"left": int((inner.position.x - win.position.x) * to_ui.x),
		"top": int((inner.position.y - win.position.y) * to_ui.y),
		"right": int((win.end.x - inner.end.x) * to_ui.x),
		"bottom": int((win.end.y - inner.end.y) * to_ui.y),
	}

static func apply(margin: MarginContainer) -> void:
	var safe := Rect2(DisplayServer.get_display_safe_area())
	var win := Rect2(Rect2i(DisplayServer.window_get_position(), DisplayServer.window_get_size()))
	var m := margins(safe, win, margin.get_viewport_rect().size)
	for side in m:
		margin.add_theme_constant_override("margin_" + side, m[side])
