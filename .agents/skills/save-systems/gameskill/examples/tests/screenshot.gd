extends SceneTree

func _initialize() -> void:
	var s := {"hp": 10, "pos": Vector2.ZERO, "inventory": [], "flags": {"met_guard": true}, "difficulty": "normal", "seed": 1}
	SaveSystem.save_atomic(SaveSystem.SLOT_PATH % 0, SaveSystem.capture_state(s))
	var old := FileAccess.open(SaveSystem.SLOT_PATH % 1, FileAccess.WRITE)
	old.store_string(JSON.stringify({"version": 1, "player": {"hp": 4, "pos": [0, 0]}, "inventory": [], "completed_quests": ["intro"], "seed": 2}))
	old.close()
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	for slot in 2:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(SaveSystem.SLOT_PATH % slot))
	print("SCREENSHOT saved")
	quit(0)
