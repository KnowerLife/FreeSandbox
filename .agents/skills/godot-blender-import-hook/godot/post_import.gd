@tool
extends EditorScenePostImport
## Godot 4 post-import hook for tagged Blender exports (GameSkill godot-blender-import-hook, MIT).
## Reads glTF extras (Blender custom properties) from node metadata "extras":
##   collider = "box" | "convex" | "trimesh"  -> StaticBody3D + CollisionShape3D under the mesh
##   group    = "a,b"                         -> persistent groups
##   remove   = 1                             -> node deleted
## Prints one POST_IMPORT line per file so headless imports can be checked.

func _post_import(scene: Node) -> Object:
	var colliders := 0
	var removed := 0
	var grouped := 0
	var problems: Array[String] = []
	var doomed: Array[Node] = []
	for node in _all(scene):
		var extras: Dictionary = node.get_meta("extras", {})
		if extras.is_empty():
			continue
		if int(extras.get("remove", 0)) == 1:
			doomed.append(node)
			continue
		var groups := str(extras.get("group", ""))
		for g in groups.split(",", false):
			node.add_to_group(g.strip_edges(), true)
			grouped += 1
		var kind := str(extras.get("collider", ""))
		if kind != "":
			if node is MeshInstance3D and (node as MeshInstance3D).mesh != null:
				if _add_collider(node as MeshInstance3D, kind, scene):
					colliders += 1
				else:
					problems.append("%s: unknown collider '%s' (use box, convex or trimesh)" % [node.name, kind])
			else:
				problems.append("%s: collider tag on a node that is not a mesh" % node.name)
	for node in doomed:
		node.get_parent().remove_child(node)
		node.free()
		removed += 1
	for p in problems:
		push_warning("POST_IMPORT_PROBLEM " + p)
	print("POST_IMPORT %s colliders=%d removed=%d grouped=%d problems=%d" % [get_source_file(), colliders, removed, grouped, problems.size()])
	return scene

func _all(root: Node) -> Array[Node]:
	var out: Array[Node] = [root]
	var i := 0
	while i < out.size():
		for c in out[i].get_children():
			out.append(c)
		i += 1
	return out

func _add_collider(mesh_node: MeshInstance3D, kind: String, owner_root: Node) -> bool:
	var shape: Shape3D
	var offset := Vector3.ZERO
	match kind:
		"box":
			var aabb := mesh_node.mesh.get_aabb()
			var box := BoxShape3D.new()
			box.size = aabb.size
			shape = box
			offset = aabb.get_center()
		"convex":
			shape = mesh_node.mesh.create_convex_shape(true, true)
		"trimesh":
			shape = mesh_node.mesh.create_trimesh_shape()
		_:
			return false
	var body := StaticBody3D.new()
	body.name = mesh_node.name + "Body"
	var col := CollisionShape3D.new()
	col.name = "Shape"
	col.shape = shape
	col.position = offset
	mesh_node.add_child(body)
	body.add_child(col)
	body.owner = owner_root
	col.owner = owner_root
	return true
