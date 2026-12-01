# GameSkill screenshot: the exported chest in Godot 4.7, closed on the left and opened by its own
# "open" animation on the right.  xvfb-run godot --path . --rendering-driver opengl3 -s shot.gd -- <out.png>
extends SceneTree

func _initialize() -> void:
	await process_frame
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.09, 0.1, 0.13)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.55, 0.58, 0.65)
	e.ambient_light_energy = 0.5
	e.glow_enabled = true
	env.environment = e
	root.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-50, 35, 0)
	sun.light_energy = 1.3
	root.add_child(sun)
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(6, 6)
	ground.mesh = pm
	var gm := StandardMaterial3D.new()
	gm.albedo_color = Color(0.2, 0.22, 0.26)
	ground.material_override = gm
	root.add_child(ground)
	for i in 2:
		var chest: Node3D = load("res://prop.glb").instantiate()
		chest.position = Vector3(-0.48 + i * 0.96, 0, 0)
		chest.rotation_degrees.y = 18 if i == 0 else -18
		root.add_child(chest)
		if i == 1:
			var ap: AnimationPlayer = chest.find_children("*", "AnimationPlayer", true, false)[0]
			ap.play("open")
			ap.seek(ap.get_animation("open").length, true)
			ap.pause()
	var cam := Camera3D.new()
	cam.fov = 40
	root.add_child(cam)
	cam.look_at_from_position(Vector3(0, 1.25, 2.25), Vector3(0, 0.3, 0))
	for k in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	var out: String = OS.get_cmdline_user_args()[0]
	root.get_texture().get_image().save_png(out)
	print("SCREENSHOT ", out)
	quit(0)
