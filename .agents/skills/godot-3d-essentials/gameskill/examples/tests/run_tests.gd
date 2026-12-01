extends SceneTree

const SceneBuilder = preload("res://scene_builder.gd")
const PlayerBody = preload("res://player_body.gd")
const RayProbe = preload("res://ray_probe.gd")

var failed := 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func _initialize() -> void:
	_run()

func _run() -> void:
	# Nodes are only inside the tree (global transforms valid) after the first frame.
	await process_frame
	# Transform basics.
	var n := Node3D.new()
	root.add_child(n)
	n.global_position = Vector3(1, 0, 2)
	check("global_position set", n.global_position.is_equal_approx(Vector3(1, 0, 2)), str(n.global_position))
	n.rotate_y(deg_to_rad(90))
	var fwd: Vector3 = -n.global_transform.basis.z
	check("rotate_y 90 turns -Z toward -X", fwd.is_equal_approx(Vector3(-1, 0, 0)), str(fwd))

	# look_at uses global coords.
	var a := Node3D.new()
	root.add_child(a)
	a.global_position = Vector3(0, 0, 0)
	a.look_at(Vector3(0, 0, -5), Vector3.UP)
	var look_fwd: Vector3 = -a.global_transform.basis.z
	check("look_at faces target", look_fwd.is_equal_approx(Vector3(0, 0, -1)), str(look_fwd))

	# Pitfall: look_at with target == position must not crash the scene.
	var same := Node3D.new()
	root.add_child(same)
	same.global_position = Vector3(2, 2, 2)
	same.look_at(Vector3(2, 2, 2), Vector3.UP)
	check("look_at same pos tolerated", true)

	# Sun + environment.
	var holder := Node3D.new()
	root.add_child(holder)
	var sun := SceneBuilder.add_sun(holder)
	check("sun added", sun is DirectionalLight3D and sun.get_parent() == holder, "sun missing")
	check("sun shadow enabled", sun.shadow_enabled, "shadows off")
	var we := SceneBuilder.add_environment(holder)
	check("environment sky", we.environment.background_mode == Environment.BG_SKY, "not sky")
	check("environment filmic", we.environment.tonemap_mode == Environment.TONE_MAPPER_FILMIC, "not filmic")
	check("environment glow", we.environment.glow_enabled, "glow off")

	# Material.
	var mi := SceneBuilder.make_box(Vector3(1, 1, 1), Color(1, 0, 0))
	check("material override set", mi.material_override is StandardMaterial3D, "no material")
	var mat: StandardMaterial3D = mi.material_override
	check("material albedo", mat.albedo_color.is_equal_approx(Color(1, 0, 0)), str(mat.albedo_color))
	check("material emission", mat.emission_enabled, "emission off")

	# Camera current.
	var cam := Camera3D.new()
	holder.add_child(cam)
	cam.current = true
	check("camera current", cam.current, "camera not current")

	# Follow camera smoothing.
	var target := Node3D.new()
	root.add_child(target)
	target.global_position = Vector3(0, 0, 0)
	cam.global_position = Vector3(0, 4, 8)
	SceneBuilder.follow_camera(cam, target, Vector3(0, 4, 8), 6.0, 0.1)
	check("follow camera moves toward desired", cam.global_position.distance_to(Vector3(0, 4, 8)) < 0.001, str(cam.global_position))

	# Physics: player falls onto floor.
	var floor_body := StaticBody3D.new()
	var fs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(10, 0.4, 10)
	fs.shape = bs
	fs.position = Vector3(0, -0.2, 0)
	floor_body.add_child(fs)
	root.add_child(floor_body)

	var player := PlayerBody.new()
	player.position = Vector3(0, 3, 0)
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.4
	cap.height = 1.4
	cs.shape = cap
	player.add_child(cs)
	root.add_child(player)

	for i in 60:
		await physics_frame
	check("player lands on floor", player.is_on_floor(), "not on floor")
	check("player y near floor top", absf(player.global_position.y - 0.7) < 0.2, str(player.global_position.y))

	# Raycast after physics frame.
	# Exclude the player standing at the origin, or the ray stops on its capsule.
	var hit := RayProbe.cast(root.world_3d, Vector3(0, 5, 0), Vector3(0, -5, 0), [player.get_rid()])
	check("raycast hits floor", not hit.is_empty(), "no hit")
	if not hit.is_empty():
		var pos: Vector3 = hit["position"]
		check("raycast hit near floor top", absf(pos.y - 0.0) < 0.3, str(pos.y))

	# Pitfall: no camera current -> nothing renders. We set one above.
	check("camera is current in tree", cam.is_inside_tree() and cam.current, "camera not current")

	quit(1 if failed > 0 else 0)
