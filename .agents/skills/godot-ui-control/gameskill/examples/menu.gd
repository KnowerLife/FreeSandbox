extends Control

var pressed_log: Array[String] = []
var status: String = ""
var volume: float = 80.0

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	theme = preload("res://ui_theme.gd").build()

	var background := ColorRect.new()
	background.name = "Background"
	background.color = Color(0.05, 0.05, 0.09)
	background.mouse_filter = Control.MOUSE_FILTER_IGNORE
	background.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(background)

	var panel := PanelContainer.new()
	panel.name = "Panel"
	panel.custom_minimum_size = Vector2(300, 0)
	panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
	panel.grow_vertical = Control.GROW_DIRECTION_BOTH
	panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	add_child(panel)

	var margin := MarginContainer.new()
	margin.name = "Margin"
	margin.add_theme_constant_override("margin_left", 16)
	margin.add_theme_constant_override("margin_right", 16)
	margin.add_theme_constant_override("margin_top", 16)
	margin.add_theme_constant_override("margin_bottom", 16)
	panel.add_child(margin)

	var items := VBoxContainer.new()
	items.name = "Items"
	items.add_theme_constant_override("separation", 10)
	margin.add_child(items)

	var title := Label.new()
	title.name = "Title"
	title.text = "Lantern Keep"
	title.add_theme_font_size_override("font_size", 32)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	items.add_child(title)

	var play_button := Button.new()
	play_button.name = "PlayButton"
	play_button.text = "Play"
	play_button.focus_mode = Control.FOCUS_ALL
	items.add_child(play_button)

	var options_button := Button.new()
	options_button.name = "OptionsButton"
	options_button.text = "Options"
	options_button.focus_mode = Control.FOCUS_ALL
	items.add_child(options_button)

	var volume_row := HBoxContainer.new()
	volume_row.name = "VolumeRow"
	items.add_child(volume_row)

	var volume_label := Label.new()
	volume_label.name = "VolumeLabel"
	volume_label.text = "Volume"
	volume_label.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	volume_row.add_child(volume_label)

	var volume_slider := HSlider.new()
	volume_slider.name = "VolumeSlider"
	volume_slider.min_value = 0
	volume_slider.max_value = 100
	volume_slider.step = 1
	volume_slider.value = 80
	volume_slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	volume_slider.focus_mode = Control.FOCUS_ALL
	volume_row.add_child(volume_slider)

	var quit_button := Button.new()
	quit_button.name = "QuitButton"
	quit_button.text = "Quit"
	quit_button.focus_mode = Control.FOCUS_ALL
	items.add_child(quit_button)

	var buttons: Array[Button] = [play_button, options_button, quit_button]
	for b: Button in buttons:
		b.focus_mode = Control.FOCUS_ALL
		b.pressed.connect(_on_pressed.bind(b.name))
		b.focus_entered.connect(_on_focus_entered.bind(b))
		b.focus_exited.connect(_on_focus_exited.bind(b))

	play_button.focus_neighbor_bottom = play_button.get_path_to(options_button)
	play_button.focus_neighbor_top = play_button.get_path_to(quit_button)
	options_button.focus_neighbor_bottom = options_button.get_path_to(volume_slider)
	options_button.focus_neighbor_top = options_button.get_path_to(play_button)
	volume_slider.focus_neighbor_bottom = volume_slider.get_path_to(quit_button)
	volume_slider.focus_neighbor_top = volume_slider.get_path_to(options_button)
	quit_button.focus_neighbor_bottom = quit_button.get_path_to(play_button)
	quit_button.focus_neighbor_top = quit_button.get_path_to(volume_slider)

	volume_slider.value_changed.connect(_on_volume_changed)

	var coins := Label.new()
	coins.name = "Coins"
	coins.text = "Coins: 0"
	coins.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	coins.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT, Control.PRESET_MODE_MINSIZE, 12)
	add_child(coins)

	call_deferred("_grab_play_focus", play_button)

func _grab_play_focus(play_button: Button) -> void:
	play_button.grab_focus()

func _on_pressed(which: String) -> void:
	pressed_log.append(which)
	if which == "PlayButton":
		status = "playing"

func _on_volume_changed(value: float) -> void:
	volume = value

func _on_focus_entered(b: Button) -> void:
	if "offset_transform_enabled" in b:
		b.pivot_offset = b.size / 2.0
		b.offset_transform_enabled = true
		b.offset_transform_scale = Vector2(1.08, 1.08)

func _on_focus_exited(b: Button) -> void:
	if "offset_transform_enabled" in b:
		b.offset_transform_scale = Vector2.ONE
		b.offset_transform_enabled = false

func item(n: String) -> Control:
	if n == "VolumeSlider":
		return get_node("Panel/Margin/Items/VolumeRow/VolumeSlider")
	return get_node("Panel/Margin/Items/" + n)
