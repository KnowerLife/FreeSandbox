extends RefCounted
# Raycast via PhysicsRayQueryParameters3D (call after a physics frame).

static func cast(world: World3D, from: Vector3, to: Vector3, exclude: Array[RID] = []) -> Dictionary:
	if world == null:
		return {}
	var space := world.direct_space_state
	var q := PhysicsRayQueryParameters3D.create(from, to)
	q.exclude = exclude
	return space.intersect_ray(q)
