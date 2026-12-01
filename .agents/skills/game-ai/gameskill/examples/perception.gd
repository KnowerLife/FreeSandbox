extends RefCounted

# View cone + line of sight + hearing radius, with short memory of last seen.

var fov_rad := deg_to_rad(70.0)
var view_range := 160.0
var hear_radius := 90.0
var memory_time := 2.0

var _last_seen := Vector2.ZERO
var _memory := 0.0

func can_see(eye: Vector2, facing: Vector2, target: Vector2, grid) -> bool:
	var offset := target - eye
	var dist := offset.length()
	if dist > view_range or dist < 0.001:
		return false
	if facing.length() > 0.001 and facing.normalized().dot(offset / dist) < cos(fov_rad * 0.5):
		return false
	var a := Vector2i(int(eye.x / 20.0), int(eye.y / 20.0))
	var b := Vector2i(int(target.x / 20.0), int(target.y / 20.0))
	if not grid.has_line_of_sight(a, b):
		return false
	_last_seen = target
	_memory = memory_time
	return true

func can_hear(eye: Vector2, target: Vector2) -> bool:
	return eye.distance_to(target) <= hear_radius

func tick_memory(dt: float) -> void:
	_memory = maxf(0.0, _memory - dt)

func remembers() -> bool:
	return _memory > 0.0

func last_seen() -> Vector2:
	return _last_seen
