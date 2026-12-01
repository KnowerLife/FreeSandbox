# GameSkill glb-godot-acceptance: the checks Godot runs on one imported GLB.
# Run by tools/accept.py after an import pass (it builds a throwaway project with res://asset.glb):
#   godot --headless --path <project> -s accept.gd -- --size 0.44,1.37,0.3 --tol 0.05 --tris 3000 --clips open
# Prints one "CHECK {json}" line per check and "DONE <failed>"; quits 1 if any check failed.
extends SceneTree

var args := {"size": "", "tol": "0.05", "tris": "0", "clips": "", "collider": "required", "settle": "120"}
var failed := 0
var asset: Node3D
var body: RigidBody3D
var start_basis: Basis
var frames := 0
var settle_frames := 120

func check(id: String, status: String, name: String, detail: String, data := {}) -> void:
	if status == "FAIL":
		failed += 1
	var d := {"id": id, "status": status, "name": name, "detail": detail}
	d.merge(data)
	print("CHECK " + JSON.stringify(d))

func parse_args() -> void:
	var a := OS.get_cmdline_user_args()
	var i := 0
	while i < a.size():
		var k := a[i].trim_prefix("--")
		if args.has(k) and i + 1 < a.size():
			args[k] = a[i + 1]
			i += 2
		else:
			i += 1

func meshes(n: Node) -> Array:
	return n.find_children("*", "MeshInstance3D", true, false)

func world_aabb(n: Node) -> AABB:
	var box := AABB()
	var first := true
	for m in meshes(n):
		var mi := m as MeshInstance3D
		if not mi.is_visible_in_tree():
			continue
		var b: AABB = mi.global_transform * mi.get_aabb()
		box = b if first else box.merge(b)
		first = false
	return box

func triangles(n: Node) -> int:
	var t := 0
	for m in meshes(n):
		var mesh: Mesh = (m as MeshInstance3D).mesh
		if mesh == null:
			continue
		for s in mesh.get_surface_count():
			var arr := mesh.surface_get_arrays(s)
			var idx = arr[Mesh.ARRAY_INDEX]
			if idx != null and idx.size() > 0:
				t += idx.size() / 3
			else:
				t += (arr[Mesh.ARRAY_VERTEX] as PackedVector3Array).size() / 3
	return t

func _initialize() -> void:
	parse_args()
	settle_frames = int(args["settle"])
	await process_frame
	var packed = load("res://asset.glb")
	if packed == null:
		check("loads", "FAIL", "the GLB loads as a scene", "load(res://asset.glb) returned null")
		print("DONE %d" % failed)
		quit(1)
		return
	asset = packed.instantiate()
	root.add_child(asset)
	check("loads", "PASS", "the GLB loads as a scene", "%d nodes" % asset.find_children("*", "", true, false).size())

	# 1. meshes and triangle budget
	var ms := meshes(asset)
	var tris := triangles(asset)
	var budget := int(args["tris"])
	if ms.is_empty():
		check("meshes", "FAIL", "there is visible geometry", "no MeshInstance3D")
	elif budget > 0:
		check("tris", "PASS" if tris <= budget else "FAIL", "triangles within the budget", "%d triangles, budget %d" % [tris, budget], {"tris": tris, "budget": budget})
	else:
		check("tris", "WARN", "triangles within the budget", "%d triangles (no --tris given)" % tris, {"tris": tris})

	# 2. size in metres, Y up
	var box := world_aabb(asset)
	var size := box.size
	var data := {"size": [snappedf(size.x, 0.001), snappedf(size.y, 0.001), snappedf(size.z, 0.001)], "min_y": snappedf(box.position.y, 0.001)}
	var tol := float(args["tol"])
	if args["size"] != "":
		var want := (args["size"] as String).split_floats(",")
		var worst := 0.0
		for i in 3:
			worst = max(worst, abs(size[i] - want[i]) / max(want[i], 0.0001))
		var ratio: float = size.y / max(want[1], 0.0001)
		data["ratio"] = snappedf(ratio, 0.01)
		check("size", "PASS" if worst <= tol else "FAIL", "size in metres matches what the game expects",
			"%.3f x %.3f x %.3f m vs %s, worst %.1f%% (tolerance %.0f%%)" % [size.x, size.y, size.z, args["size"], worst * 100.0, tol * 100.0], data)
	else:
		var big: float = max(size.x, max(size.y, size.z))
		check("size", "WARN" if big > 0.05 and big < 50.0 else "FAIL", "size in metres is plausible",
			"%.3f x %.3f x %.3f m (no --size given)" % [size.x, size.y, size.z], data)

	# 3. origin at the base, centred
	var off_ground: float = abs(box.position.y)
	check("ground", "PASS" if off_ground <= max(0.02, size.y * 0.02) else "FAIL", "origin sits at the base (lowest point at y = 0)",
		"lowest point y = %.3f m" % box.position.y, {"min_y": snappedf(box.position.y, 0.001)})
	var c := box.get_center()
	var dx: float = abs(c.x) / max(size.x, 0.0001)
	var dz: float = abs(c.z) / max(size.z, 0.0001)
	check("centred", "PASS" if dx <= 0.25 and dz <= 0.25 else "FAIL", "origin is under the object, not off to one side",
		"centre offset x %.3f m, z %.3f m" % [c.x, c.z])

	# 4. materials
	var bare := 0
	for m in ms:
		var mi := m as MeshInstance3D
		if mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			if mi.get_active_material(s) == null:
				bare += 1
	check("materials", "PASS" if bare == 0 else "FAIL", "every surface has a material", "%d surface(s) without one" % bare)

	# 5. colliders from the file (Godot import hints: -col, -convcol, -colonly, -convcolonly)
	var shapes := asset.find_children("*", "CollisionShape3D", true, false)
	body = RigidBody3D.new()
	body.name = "AcceptBody"
	var auto := false
	for s in shapes:
		var cs := s as CollisionShape3D
		if cs.shape == null:
			continue
		var copy := CollisionShape3D.new()
		copy.shape = cs.shape
		if cs.shape is ConcavePolygonShape3D:   # trimesh (-col, -colonly) cannot move: test with its convex hull
			copy.shape = _convex_from_faces(cs.shape as ConcavePolygonShape3D)
		copy.transform = asset.global_transform.affine_inverse() * cs.global_transform
		body.add_child(copy)
	if shapes.is_empty():
		if args["collider"] == "auto":
			auto = true
			for m in ms:
				var mi := m as MeshInstance3D
				if mi.mesh == null:
					continue
				var hull := CollisionShape3D.new()
				hull.shape = mi.mesh.create_convex_shape(true, true)
				hull.transform = asset.global_transform.affine_inverse() * mi.global_transform
				body.add_child(hull)
			check("colliders", "WARN", "the file brings its own colliders", "none; built %d convex hull(s) because --collider auto" % ms.size())
		else:
			check("colliders", "FAIL", "the file brings its own colliders", "no CollisionShape3D after import")
	else:
		check("colliders", "PASS", "the file brings its own colliders", "%d collision shape(s)" % shapes.size(), {"shapes": shapes.size()})

	# 6. animation clips the game calls
	var players := asset.find_children("*", "AnimationPlayer", true, false)
	var have := []
	for p in players:
		for a in (p as AnimationPlayer).get_animation_list():
			have.append(String(a))
	if args["clips"] != "":
		var missing := []
		for want_clip in (args["clips"] as String).split(","):
			if not have.has(want_clip):
				missing.append(want_clip)
		check("clips", "PASS" if missing.is_empty() else "FAIL", "the clips the game calls are there",
			"have %s" % str(have) + ("" if missing.is_empty() else ", missing %s" % str(missing)), {"clips": have})
		for p in players:
			var ap := p as AnimationPlayer
			for a in ap.get_animation_list():
				ap.play(a)
				ap.seek(ap.get_animation(a).length, true)
				ap.stop()
	else:
		check("clips", "WARN", "the clips the game calls are there", "have %s (no --clips given)" % str(have), {"clips": have})

	# 7. physics: drop it on a floor and let it settle
	if body.get_child_count() == 0:
		check("physics", "FAIL", "it rests on a floor without sinking or tipping", "skipped: no collider to simulate")
		body.free()
		print("DONE %d" % failed)
		quit(1)
		return
	var floor := StaticBody3D.new()
	var fs := CollisionShape3D.new()
	var plate := BoxShape3D.new()
	plate.size = Vector3(20, 1, 20)
	fs.shape = plate
	fs.position = Vector3(0, -0.5, 0)
	floor.add_child(fs)
	root.add_child(floor)
	for co in asset.find_children("*", "CollisionObject3D", true, false):
		(co as CollisionObject3D).collision_layer = 0   # the imported bodies ride along; only AcceptBody collides
		(co as CollisionObject3D).collision_mask = 0
	asset.get_parent().remove_child(asset)
	body.add_child(asset)
	body.position = Vector3(0, 0.02, 0)
	body.mass = 5.0
	root.add_child(body)
	start_basis = body.global_transform.basis
	set_meta("auto", auto)

func _convex_from_faces(sh: ConcavePolygonShape3D) -> Shape3D:
	var cv := ConvexPolygonShape3D.new()
	cv.points = sh.get_faces()
	return cv

func _physics_process(_delta: float) -> bool:
	if body == null or not body.is_inside_tree():
		if Engine.get_physics_frames() > 600:
			print("CHECK " + JSON.stringify({"id": "physics", "status": "FAIL", "name": "it rests on a floor without sinking or tipping", "detail": "setup never finished"}))
			quit(1)
		return false
	frames += 1
	if frames < settle_frames:
		return false
	var low := world_aabb(asset).position.y
	var tilt := rad_to_deg(start_basis.y.angle_to(body.global_transform.basis.y))
	var speed := body.linear_velocity.length()
	var ok := low > -0.02 and tilt < 10.0 and speed < 0.05
	check("physics", "PASS" if ok else "FAIL", "it rests on a floor without sinking or tipping",
		"after %d frames: lowest point %.3f m, tilt %.1f deg, speed %.3f m/s" % [frames, low, tilt, speed],
		{"low": snappedf(low, 0.001), "tilt": snappedf(tilt, 0.1)})
	print("DONE %d" % failed)
	quit(1 if failed else 0)
	return true
