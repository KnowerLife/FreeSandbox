# Renders foliage.tscn with the real (OpenGL) renderer and saves two frames about one
# second apart, so the test can see the wind move the leaves and grass.
#   godot --path . --rendering-driver opengl3 -s shoot_foliage.gd -- <out prefix>
extends SceneTree

func _init() -> void:
	var out := "res://foliage"
	for a in OS.get_cmdline_user_args():
		out = a
	var scene := (load("res://foliage.tscn") as PackedScene).instantiate()
	root.add_child(scene)
	for i in 30:
		await process_frame
	await RenderingServer.frame_post_draw
	var a := root.get_texture().get_image()
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 1100:
		await process_frame
	await RenderingServer.frame_post_draw
	var b := root.get_texture().get_image()
	print("FOLIAGE_SAVE ", a.save_png(out + "_a.png"), " ", b.save_png(out + "_b.png"), " ", a.get_width(), "x", a.get_height())
	scene.free()
	quit()
