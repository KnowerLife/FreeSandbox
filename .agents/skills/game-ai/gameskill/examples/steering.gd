extends RefCounted

# Steering behaviors: seek, arrive, flee, separation. All return a force.

static func seek(pos: Vector2, vel: Vector2, target: Vector2, max_speed: float, max_force: float) -> Vector2:
	var desired := (target - pos).normalized() * max_speed
	return (desired - vel).limit_length(max_force)

static func arrive(pos: Vector2, vel: Vector2, target: Vector2, max_speed: float, max_force: float, slow_radius: float) -> Vector2:
	var offset := target - pos
	var dist := offset.length()
	if dist < 0.001:
		return (-vel).limit_length(max_force)
	var ramped := max_speed * minf(dist / slow_radius, 1.0)
	var desired := offset / dist * ramped
	return (desired - vel).limit_length(max_force)

static func flee(pos: Vector2, vel: Vector2, threat: Vector2, max_speed: float, max_force: float, panic_radius: float) -> Vector2:
	var offset := pos - threat
	var dist := offset.length()
	if dist > panic_radius or dist < 0.001:
		return Vector2.ZERO
	var desired := offset / dist * max_speed
	return (desired - vel).limit_length(max_force)

static func separation(pos: Vector2, neighbors: Array, radius: float, max_force: float) -> Vector2:
	var push := Vector2.ZERO
	for n in neighbors:
		var other: Vector2 = n
		var d := pos - other
		var len := d.length()
		if len > 0.001 and len < radius:
			push += d / len * (1.0 - len / radius)
	return push.limit_length(max_force)
