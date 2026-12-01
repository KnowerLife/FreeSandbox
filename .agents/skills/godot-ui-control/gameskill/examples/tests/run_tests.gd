extends SceneTree

var passed := 0
var total := 0
# Headless mode ignores window resizes, so the menu lives inside a plain
# Control "window" whose size we set; full-rect anchors follow it the same way.
var host := Control.new()

func _initialize() -> void:
	await _run()

func _run() -> void:
	host.size = Vector2(640, 360)
	get_root().add_child(host)
	var menu_scene: PackedScene = load("res://menu.tscn")
	var menu: Control = menu_scene.instantiate()
	host.add_child(menu)
	await process_frame
	await process_frame
	await process_frame

	_check("root full rect", _check_root_size(menu))
	_check("panel centered", _check_panel_centered(menu))
	_check("items stacked", _check_items_stacked(menu))
	_check("margin 16", _check_margin(menu))
	_check("size flags", _check_size_flags(menu))
	_check("theme inherited", _check_theme(menu))
	_check("initial focus", _check_initial_focus(menu))
	_check("focus navigation", await _check_focus_navigation(menu))
	_check("resize responsive", await _check_resize(menu))
	_check("button signal", _check_button_signal(menu))
	_check("slider signal", _check_slider(menu))
	_check("focus pop", await _check_focus_pop(menu))
	_check("background ignores mouse", _check_background_mouse(menu))
	_check("no godot3 names", _check_no_rect_size(menu))

	print("RESULT %d/%d" % [passed, total])
	quit(0 if passed == total else 1)

func _check(name: String, result: bool, details: String = "") -> void:
	total += 1
	if result:
		passed += 1
		print("PASS " + name)
	else:
		print("FAIL " + name + (": " + details if details != "" else ""))

func _check_root_size(menu: Control) -> bool:
	return menu.size == Vector2(640, 360)

func _check_panel_centered(menu: Control) -> bool:
	var panel: Control = menu.get_node("Panel")
	var panel_center: Vector2 = panel.global_position + panel.size / 2.0
	var viewport_center: Vector2 = Vector2(640, 360) / 2.0
	return abs(panel_center.x - viewport_center.x) < 1.0 and abs(panel_center.y - viewport_center.y) < 1.0

func _check_items_stacked(menu: Control) -> bool:
	var items: VBoxContainer = menu.get_node("Panel/Margin/Items")
	var children: Array[Node] = items.get_children()
	for i in range(children.size() - 1):
		var a: Control = children[i]
		var b: Control = children[i + 1]
		var gap: float = b.position.y - (a.position.y + a.size.y)
		if abs(gap - 10.0) > 0.5:
			return false
	return true

func _check_margin(menu: Control) -> bool:
	var margin: Control = menu.get_node("Panel/Margin")
	var items: Control = menu.get_node("Panel/Margin/Items")
	var diff: Vector2 = items.global_position - margin.global_position
	return abs(diff.x - 16.0) < 0.5 and abs(diff.y - 16.0) < 0.5

func _check_size_flags(menu: Control) -> bool:
	var row: HBoxContainer = menu.get_node("Panel/Margin/Items/VolumeRow")
	var label: Control = menu.get_node("Panel/Margin/Items/VolumeRow/VolumeLabel")
	var slider: Control = menu.get_node("Panel/Margin/Items/VolumeRow/VolumeSlider")
	var sep: int = row.get_theme_constant("separation")
	return slider.size.x > label.size.x and abs(label.size.x + sep + slider.size.x - row.size.x) < 1.0

func _check_theme(menu: Control) -> bool:
	var play: Button = menu.get_node("Panel/Margin/Items/PlayButton")
	var title: Label = menu.get_node("Panel/Margin/Items/Title")
	return play.get_theme_font_size("font_size") == 18 and title.get_theme_font_size("font_size") == 32 and play.get_theme_color("font_color") == Color(0.95, 0.85, 0.55)

func _check_initial_focus(menu: Control) -> bool:
	var play: Button = menu.get_node("Panel/Margin/Items/PlayButton")
	return get_root().gui_get_focus_owner() == play

func _check_focus_navigation(menu: Control) -> bool:
	var expected: Array[String] = ["OptionsButton", "VolumeSlider", "QuitButton", "PlayButton"]
	var actual: Array[String] = []
	var moved := true
	for i in range(4):
		var down := InputEventAction.new()
		down.action = "ui_down"
		down.pressed = true
		Input.parse_input_event(down)
		var up := InputEventAction.new()
		up.action = "ui_down"
		up.pressed = false
		Input.parse_input_event(up)
		await process_frame
		await process_frame
		var owner: Control = get_root().gui_get_focus_owner()
		if owner == null:
			moved = false
			break
		actual.append(owner.name)
	if not moved:
		return false
	return actual == expected

func _check_resize(menu: Control) -> bool:
	host.size = Vector2(1280, 720)
	await process_frame
	await process_frame
	await process_frame
	var panel: Control = menu.get_node("Panel")
	var panel_center: Vector2 = panel.global_position + panel.size / 2.0
	var viewport_center: Vector2 = Vector2(1280, 720) / 2.0
	var panel_ok: bool = abs(panel_center.x - viewport_center.x) < 1.0 and abs(panel_center.y - viewport_center.y) < 1.0
	var coins: Control = menu.get_node("Coins")
	var coins_ok: bool = abs((coins.global_position.x + coins.size.x) - (1280.0 - 12.0)) < 1.0 and abs(coins.global_position.y - 12.0) < 1.0
	host.size = Vector2(640, 360)
	await process_frame
	await process_frame
	return panel_ok and coins_ok

func _check_button_signal(menu: Control) -> bool:
	var play: Button = menu.get_node("Panel/Margin/Items/PlayButton")
	play.pressed.emit()
	return menu.status == "playing" and menu.pressed_log == ["PlayButton"]

func _check_slider(menu: Control) -> bool:
	var slider: HSlider = menu.get_node("Panel/Margin/Items/VolumeRow/VolumeSlider")
	slider.value = 35
	return menu.volume == 35.0

func _check_focus_pop(menu: Control) -> bool:
	var options: Button = menu.get_node("Panel/Margin/Items/OptionsButton")
	var play: Button = menu.get_node("Panel/Margin/Items/PlayButton")
	var before: Vector2 = options.position
	options.grab_focus()
	await process_frame
	await process_frame
	var scale_ok: bool = false
	if not ("offset_transform_scale" in options):
		return false  # Godot 4.7+ property; must exist on this engine
	if true:
		scale_ok = options.offset_transform_scale == Vector2(1.08, 1.08)
	var pos_ok: bool = options.position == before
	play.grab_focus()
	await process_frame
	await process_frame
	var reset_ok: bool = true
	if "offset_transform_scale" in options:
		reset_ok = options.offset_transform_scale == Vector2.ONE
	return scale_ok and pos_ok and reset_ok

func _check_background_mouse(menu: Control) -> bool:
	var bg: ColorRect = menu.get_node("Background")
	return bg.mouse_filter == Control.MOUSE_FILTER_IGNORE

func _check_no_rect_size(menu: Control) -> bool:
	var play: Control = menu.get_node("Panel/Margin/Items/PlayButton")
	return not ("rect_size" in play)
