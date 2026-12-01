# Patterns 3 and 4: report the build context and prove where writes work.
extends Node

func _ready() -> void:
	var ctx := {
		"template": OS.has_feature("template"),
		"editor": OS.has_feature("editor"),
		"debug": OS.is_debug_build(),
		"demo": OS.has_feature("demo"),
		"web": OS.has_feature("web"),
		"headless": DisplayServer.get_name() == "headless",
		"user_dir": OS.get_user_data_dir(),
	}
	# Pattern 4: user:// survives export, res:// is read-only in a pack.
	var f := FileAccess.open(save_path(), FileAccess.WRITE)
	ctx["user_write"] = f != null
	if f:
		f.store_string("saved")
		f.close()
	var r := FileAccess.open("res://write_test.txt", FileAccess.WRITE)
	ctx["res_write"] = r != null
	# Non-resource files (.txt) are only in the build if the preset's filter
	# adds them. Godot 4 imports .json as a JSON resource, so it ships anyway.
	ctx["txt_included"] = FileAccess.file_exists("res://data/notes.txt")
	ctx["json_included"] = FileAccess.file_exists("res://data/levels.json")
	print("CONTEXT ", JSON.stringify(ctx))
	if DisplayServer.get_name() == "headless":
		get_tree().quit()
		return
	var label := Label.new()
	label.text = "Exported Linux build (template)\n\n" + JSON.stringify(ctx, "  ")
	label.position = Vector2(24, 16)
	var bg := ColorRect.new()
	bg.color = Color(0.14, 0.15, 0.18)
	bg.size = Vector2(640, 360)
	add_child(bg)
	add_child(label)
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--shot="):
			for i in 3:
				await get_tree().process_frame
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png(arg.trim_prefix("--shot="))
			print("SCREENSHOT saved")
			get_tree().quit()

func save_path() -> String:
	return "user://savegame.txt"
