# GameSkill acceptance check: the chest Construct exported, imported by Godot like any .glb in res://.
# Prints PASS/FAIL lines. Run after an import pass:  godot --headless --path . -s check_chest.gd
extends SceneTree

const ConstructJoints = preload("res://construct_joints.gd")
const PARTS = ["plinth", "body", "lid", "hinge", "latch", "handle-left", "handle-right",
	"lantern-base", "lantern-glass", "lantern-cap", "lantern-ring"]

var failed := 0
var frames := 0
var glued: Node3D
var start := {}
var size_m: Array

func check(ok: bool, name: String, detail := "") -> void:
	if not ok:
		failed += 1
	print(("PASS " if ok else "FAIL ") + name + (": " + detail if detail != "" else ""))

func names_under(n: Node) -> PackedStringArray:
	var out := PackedStringArray()
	for c in n.find_children("*", "", true, false):
		out.append(String(c.name))
	return out

func mesh_aabb(n: Node) -> AABB:
	var box := AABB()
	var first := true
	for m in n.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		var b: AABB = mi.global_transform * mi.get_aabb()
		box = b if first else box.merge(b)
		first = false
	return box

func _initialize() -> void:
	await process_frame   # the root window is in the tree from the first frame on
	var scene: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://scene.json"))
	size_m = scene["size_m"]
	# 1. the prop: named parts, a collider per part, the open animation
	var prop: Node3D = load("res://prop.glb").instantiate()
	root.add_child(prop)
	var names := names_under(prop)
	var missing := []
	for p in PARTS:
		var found := false
		for n in names:
			if n == p or n.begins_with(p + ":") or n.begins_with(p + "-"):
				found = true
				break
		if not found:
			missing.append(p)
	check(missing.is_empty(), "every part arrives as a named node", "%d/%d" % [PARTS.size() - missing.size(), PARTS.size()] + ("" if missing.is_empty() else " missing " + str(missing)))
	var shapes := prop.find_children("*", "CollisionShape3D", true, false)
	check(shapes.size() >= PARTS.size(), "--colliders: a collision shape per part (-convcolonly)", "%d shapes" % shapes.size())
	var box := mesh_aabb(prop)
	var worst := 0.0
	for i in 3:
		worst = max(worst, abs(box.size[i] - float(size_m[i])) / float(size_m[i]))
	check(worst <= 0.02, "size in metres matches the scene (within 2%)", "%.3f x %.3f x %.3f m vs %s, worst %.1f%%" % [box.size.x, box.size.y, box.size.z, str(size_m), worst * 100.0])
	var players := prop.find_children("*", "AnimationPlayer", true, false)
	var ap: AnimationPlayer = players[0] if players.size() > 0 else null
	check(ap != null and ap.has_animation("open"), "the open animation is there", "" if ap == null else str(ap.get_animation_list()))
	if ap != null and ap.has_animation("open"):
		var latch := _find_mesh(prop, "latch")
		var glass := _find_mesh(prop, "lantern-glass")
		var z0 := centre(latch).z
		var g0 := centre(glass)
		ap.play("open")
		ap.seek(ap.get_animation("open").length, true)
		ap.pause()
		var l1 := centre(latch)
		var g1 := centre(glass)
		check(z0 > 0.15 and l1.z < -0.1 and l1.y > 0.5, "opening swings the latch up and over to the back", "latch z %.2f -> %.2f m, y %.2f m" % [z0, l1.z, l1.y])
		check(g1.z < -0.3 and g0.z > -0.05, "the lantern rides on the lid to the back", "lantern (y %.2f, z %.2f) -> (y %.2f, z %.2f)" % [g0.y, g0.z, g1.y, g1.z])
	prop.queue_free()
	# 2. glued pieces: two rigid bodies, the lid hung on its hinge, settling on a floor
	glued = load("res://glued.glb").instantiate()
	root.add_child(glued)
	var bodies := glued.find_children("*", "RigidBody3D", true, false)
	var bnames := []
	for b in bodies:
		bnames.append(String(b.name))
	bnames.sort()
	check(bodies.size() == 2, "--pieces glued: one body for the chest, one for the lid", str(bnames))
	var made := ConstructJoints.connect_joints(glued)
	check(made == 1, "construct_joints.gd hangs the lid on a HingeJoint3D", "%d joint(s)" % made)
	var floor := StaticBody3D.new()
	var fs := CollisionShape3D.new()
	var plane := BoxShape3D.new()
	plane.size = Vector3(4, 0.2, 4)
	fs.shape = plane
	fs.position = Vector3(0, -0.1, 0)
	floor.add_child(fs)
	root.add_child(floor)
	for b in bodies:
		start[b] = (b as Node3D).global_position

func centre(n: Node3D) -> Vector3:
	var mi := n as MeshInstance3D
	return (mi.global_transform * mi.get_aabb()).get_center()

func _find_mesh(n: Node, part: String) -> Node3D:
	for m in n.find_children("*", "MeshInstance3D", true, false):
		if String(m.name) == part or String(m.name) == part + "_mesh":   # Godot turns "lid:mesh" into "lid_mesh"
			return m
	return null

func _physics_process(_delta: float) -> bool:
	if glued == null or start.is_empty():
		if Engine.get_physics_frames() > 600:   # setup never finished: fail instead of hanging
			print("FAIL setup did not finish")
			quit(1)
		return false
	frames += 1
	if frames < 60:
		return false
	var drift := 0.0
	for b in start:
		drift = max(drift, ((b as Node3D).global_position - start[b]).length())
	check(drift < 0.02, "60 physics frames on a floor: the glued chest settles in place", "largest move %.1f cm" % (drift * 100.0))
	var low := INF
	for b in start:
		low = min(low, mesh_aabb(b).position.y)
	check(low > -0.02, "nothing sinks through the floor", "lowest point %.3f m" % low)
	print("DONE %d failed" % failed)
	quit(1 if failed else 0)
	return true
