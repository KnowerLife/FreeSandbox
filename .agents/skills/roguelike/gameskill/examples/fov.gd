extends RefCounted
# Symmetric shadowcasting (Albert Ford style). Floor visible if centre in range; wall if any part.

var map: RefCounted
var visible: Dictionary = {}


func compute(m: RefCounted, origin: Vector2i, radius: int) -> Dictionary:
	map = m
	visible.clear()
	visible[origin] = true
	for q in 4:
		_scan(q, 1, -1.0, 1.0, origin, radius)
	return visible


func _is_wall(q: int, depth: int, col: int, origin: Vector2i) -> bool:
	var p: Vector2i = _transform(q, depth, col, origin)
	return map.is_wall(p.x, p.y)


func _transform(q: int, depth: int, col: int, origin: Vector2i) -> Vector2i:
	match q:
		0: return origin + Vector2i(col, -depth)
		1: return origin + Vector2i(depth, -col)
		2: return origin + Vector2i(col, depth)
		_: return origin + Vector2i(-depth, col)


func _scan(q: int, depth: int, start: float, end: float, origin: Vector2i, radius: int) -> void:
	if depth > radius:
		return
	var col_min: int = int(floor(depth * start + 0.5))
	var col_max: int = int(ceil(depth * end - 0.5))
	var prev_wall: int = -1
	for col in range(col_min, col_max + 1):
		var p: Vector2i = _transform(q, depth, col, origin)
		var dx: int = p.x - origin.x
		var dy: int = p.y - origin.y
		var in_circle: bool = dx * dx + dy * dy <= radius * radius
		var wall: bool = map.is_wall(p.x, p.y)
		var centre_inside: bool = (depth * start <= float(col)) and (float(col) <= depth * end)
		if in_circle and (wall or centre_inside):
			visible[p] = true
		if prev_wall == 1 and not wall:
			start = (2.0 * float(col) - 1.0) / (2.0 * float(depth))
		if prev_wall == 0 and wall:
			_scan(q, depth + 1, start, (2.0 * float(col) - 1.0) / (2.0 * float(depth)), origin, radius)
		prev_wall = 1 if wall else 0
	if prev_wall == 0:
		_scan(q, depth + 1, start, end, origin, radius)
