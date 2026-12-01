# 200 sprites sharing one texture (1 draw call) next to a 1000-instance MultiMesh.
extends SceneTree

func _initialize() -> void:
	var img := Image.create(8, 8, false, Image.FORMAT_RGBA8)
	img.fill(Color(0.4, 0.8, 0.5))
	var shared := ImageTexture.create_from_image(img)
	for i in 200:
		var s := Sprite2D.new()
		s.texture = shared
		s.position = Vector2(20 + (i % 20) * 14, 60 + (i / 20) * 20)
		root.add_child(s)
	var mm := MultiMesh.new()
	mm.mesh = QuadMesh.new()
	(mm.mesh as QuadMesh).size = Vector2(5, 5)
	mm.instance_count = 1000
	for i in 1000:
		mm.set_instance_transform_2d(i, Transform2D(0, Vector2(340 + (i % 40) * 7, 60 + (i / 40) * 8)))
	var mmi := MultiMeshInstance2D.new()
	mmi.multimesh = mm
	mmi.modulate = Color(0.95, 0.7, 0.35)
	root.add_child(mmi)
	var l := Label.new()
	l.text = "200 sprites, one shared texture          1000 MultiMesh instances"
	l.position = Vector2(16, 16)
	root.add_child(l)
	for i in 3:
		await process_frame
	await RenderingServer.frame_post_draw
	var calls := int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
	var l2 := Label.new()
	l2.text = "draw calls this frame: %d (including the labels)" % calls
	l2.position = Vector2(16, 300)
	root.add_child(l2)
	for i in 2:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
