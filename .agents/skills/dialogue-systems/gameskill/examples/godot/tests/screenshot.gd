extends SceneTree
## Capture a screenshot of the dialogue box after one river-ask interaction.

func _initialize() -> void:
	_run()


func _run() -> void:
	var scene: PackedScene = load("res://dialogue_box.tscn")
	var box: Control = scene.instantiate()
	root.add_child(box)

	for i in range(5):
		await process_frame

	var runner: RefCounted = box.runner
	var choices: Array = runner.last_choices if "last_choices" in runner else []
	if choices.is_empty():
		# The runner does not expose last_choices; drive via the box's UI buttons.
		_click_choice_by_key(box, "OPT_ASK_RIVER")
		for i in range(5):
			await process_frame
		_click_continue(box)
		for i in range(5):
			await process_frame

	var out_path := "../../screenshot.png"
	var args := OS.get_cmdline_user_args()
	if args.size() > 0:
		out_path = args[0]
	var img := root.get_viewport().get_texture().get_image()
	img.save_png(out_path)
	print("Saved screenshot to " + out_path)
	quit(0)


func _click_choice_by_key(box: Control, key: String) -> void:
	var choices_box: VBoxContainer = box.get_node("%ChoicesBox")
	for child in choices_box.get_children():
		if child is Button and child.text == key:
			child.pressed.emit()
			return
	# Fall back to matching localized text via runner.
	var runner: RefCounted = box.runner
	for child in choices_box.get_children():
		if child is Button and child.text == runner.localize(key):
			child.pressed.emit()
			return


func _click_continue(box: Control) -> void:
	var choices_box: VBoxContainer = box.get_node("%ChoicesBox")
	for child in choices_box.get_children():
		if child is Button and child.text == "Continue":
			child.pressed.emit()
			return
