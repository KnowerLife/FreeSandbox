# GameSkill glb-godot-acceptance: render res://asset.glb twice, as imported (left) and at the end of a clip
# (right), with its colliders drawn as wireframe boxes.  Run by accept.py --shot (needs a display or xvfb):
#   godot --path <project> --rendering-driver opengl3 -s shot.gd -- out.png [--clip open]
extends SceneTree

func _initialize() -> void:
	await process_frame
	var a := OS.get_cmdline_user_args()
	var out: String = a[0]
	var clip := ""
	if a.size() >= 3 and a[1] == "--clip":
		clip = a[2]
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.1, 0.11, 0.14)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.6, 0.62, 0.68)
	e.ambient_light_energy = 0.55
	env.environment = e
	root.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48, 32, 0)
	sun.light_energy = 1.25
	sun.shadow_enabled = true
	root.add_child(sun)
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(8, 8)
	ground.mesh = pm
	var gm := StandardMaterial3D.new()
	gm.albedo_color = Color(0.22, 0.25, 0.22)
	ground.material_override = gm
	root.add_child(ground)
	var height := 1.0
	for i in 2:
		var n: Node3D = load("res://asset.glb").instantiate()
		root.add_child(n)
		var box := AABB()
		var first := true
		for m in n.find_children("*", "MeshInstance3D", true, false):
			var b: AABB = (m as MeshInstance3D).global_transform * (m as MeshInstance3D).get_aabb()
			box = b if first else box.merge(b)
			first = false
		height = max(box.size.y, 0.01)
		n.position = Vector3((-0.42 + i * 0.84) * height, 0, 0)
		n.rotation_degrees.y = 28 if i == 0 else -28
		if i == 1 and clip != "":
			for p in n.find_children("*", "AnimationPlayer", true, false):
				var ap := p as AnimationPlayer
				if ap.has_animation(clip):
					ap.play(clip)
					ap.seek(ap.get_animation(clip).length, true)
					ap.pause()
		for s in n.find_children("*", "CollisionShape3D", true, false):
			var cs := s as CollisionShape3D
			if cs.shape == null:
				continue
			var wire := MeshInstance3D.new()
			wire.mesh = cs.shape.get_debug_mesh()
			var wm := StandardMaterial3D.new()
			wm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			wm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			wm.no_depth_test = true
			wm.albedo_color = Color(0.35, 0.95, 0.75, 0.18)
			wire.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			wire.material_override = wm
			cs.add_child(wire)
	var cam := Camera3D.new()
	cam.fov = 38
	root.add_child(cam)
	cam.look_at_from_position(Vector3(0, height * 0.95, height * 2.1), Vector3(0, height * 0.5, 0))
	for k in 6:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(out)
	print("SCREENSHOT ", out)
	quit(0)
