extends SceneTree
## Screenshot helper: the imported shed with its colliders drawn as tinted overlays (GameSkill, MIT).
func _init():
	var root := Node3D.new()
	get_root().add_child.call_deferred(root)
	var shed: Node3D = load("res://assets/potting-shed.glb").instantiate()
	root.add_child(shed)
	var tint := StandardMaterial3D.new()
	tint.albedo_color = Color(0.2, 1.0, 0.4, 0.35)
	tint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	tint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var stack: Array[Node] = [shed]
	while stack.size() > 0:
		var n: Node = stack.pop_back()
		if n is CollisionShape3D and (n as CollisionShape3D).shape:
			var mi := MeshInstance3D.new()
			mi.mesh = (n as CollisionShape3D).shape.get_debug_mesh()
			mi.material_override = tint
			n.add_child(mi)
		for c in n.get_children():
			stack.append(c)
	var cam := Camera3D.new()
	root.add_child(cam)
	cam.position = Vector3(2.6, 2.2, 3.2)
	cam.look_at_from_position(cam.position, Vector3(0, 0.7, 0), Vector3.UP)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-50, 30, 0)
	root.add_child(sun)
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color(0.12, 0.13, 0.16)
	env.environment.ambient_light_color = Color(0.5, 0.5, 0.55)
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	root.add_child(env)
