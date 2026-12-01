# gamedev-godot-pipeline "verify scale in-scene": instance the imported glTF and print its
# world-space AABB as JSON.   godot --headless --path . -s measure_glb.gd
extends SceneTree

func _aabb(n: Node, acc: Array) -> void:
	if n is MeshInstance3D:
		var mi := n as MeshInstance3D
		var box: AABB = mi.global_transform * mi.get_aabb()
		acc.append(box)
	for c in n.get_children():
		_aabb(c, acc)

func _init() -> void:
	var scene := (load("res://moss_courier.glb") as PackedScene).instantiate()
	root.add_child(scene)
	await process_frame
	var boxes := []
	_aabb(scene, boxes)
	var total: AABB = boxes[0]
	for b in boxes:
		total = total.merge(b)
	print("@@JSON@@", JSON.stringify({"meshes": boxes.size(), "pos": [total.position.x, total.position.y, total.position.z], "size": [total.size.x, total.size.y, total.size.z]}))
	quit()
