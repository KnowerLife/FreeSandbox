extends RefCounted
# Rooms-and-corridors dungeon on a grid. Deterministic given a seeded RNG.

const WALL := 0
const FLOOR := 1

var width: int
var height: int
var cells: Array = []          # cells[y][x] -> WALL/FLOOR
var rooms: Array = []          # Array of Rect2i
var start: Vector2i = Vector2i.ZERO
var stairs: Vector2i = Vector2i.ZERO


func _init(w: int, h: int) -> void:
	width = w
	height = h
	for y in height:
		var row: Array = []
		for x in width:
			row.append(WALL)
		cells.append(row)


func is_wall(x: int, y: int) -> bool:
	if x < 0 or y < 0 or x >= width or y >= height:
		return true
	var row: Array = cells[y]
	var v: int = row[x]
	return v == WALL


func is_floor(x: int, y: int) -> bool:
	return not is_wall(x, y)


func _carve_room(r: Rect2i) -> void:
	for y in range(r.position.y, r.position.y + r.size.y):
		for x in range(r.position.x, r.position.x + r.size.x):
			var row: Array = cells[y]
			row[x] = FLOOR


func _carve_h(x0: int, x1: int, y: int) -> void:
	var a: int = mini(x0, x1)
	var b: int = maxi(x0, x1)
	for x in range(a, b + 1):
		var row: Array = cells[y]
		row[x] = FLOOR


func _carve_v(y0: int, y1: int, x: int) -> void:
	var a: int = mini(y0, y1)
	var b: int = maxi(y0, y1)
	for y in range(a, b + 1):
		var row: Array = cells[y]
		row[x] = FLOOR


func generate(rng: RandomNumberGenerator, max_rooms: int = 12) -> void:
	rooms.clear()
	for y in height:
		var row: Array = cells[y]
		for x in width:
			row[x] = WALL
	var attempts: int = 0
	while rooms.size() < max_rooms and attempts < max_rooms * 8:
		attempts += 1
		var rw: int = rng.randi_range(4, 9)
		var rh: int = rng.randi_range(3, 7)
		var rx: int = rng.randi_range(1, width - rw - 2)
		var ry: int = rng.randi_range(1, height - rh - 2)
		var r := Rect2i(rx, ry, rw, rh)
		var ok: bool = true
		for other in rooms:
			var o: Rect2i = other
			if r.grow(1).intersects(o):
				ok = false
				break
		if not ok:
			continue
		_carve_room(r)
		if rooms.size() > 0:
			var prev: Rect2i = rooms[rooms.size() - 1]
			var pc: Vector2i = _center(prev)
			var cc: Vector2i = _center(r)
			if rng.randi_range(0, 1) == 0:
				_carve_h(pc.x, cc.x, pc.y)
				_carve_v(pc.y, cc.y, cc.x)
			else:
				_carve_v(pc.y, cc.y, pc.x)
				_carve_h(pc.x, cc.x, cc.y)
		rooms.append(r)
	_connectivity_pass(rng)
	if rooms.size() > 0:
		var first: Rect2i = rooms[0]
		start = _center(first)
		stairs = _farthest_floor(start)


func _center(r: Rect2i) -> Vector2i:
	return Vector2i(r.position.x + r.size.x / 2, r.position.y + r.size.y / 2)


func flood_fill(from: Vector2i) -> Dictionary:
	var seen: Dictionary = {}
	if is_wall(from.x, from.y):
		return seen
	var stack: Array = [from]
	seen[from] = true
	while stack.size() > 0:
		var c: Vector2i = stack.pop_back()
		for d in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			var n: Vector2i = c + d
			if is_floor(n.x, n.y) and not seen.has(n):
				seen[n] = true
				stack.append(n)
	return seen


func all_floor_connected() -> bool:
	var total: int = 0
	for y in height:
		var row: Array = cells[y]
		for x in width:
			if row[x] == FLOOR:
				total += 1
	if total == 0:
		return false
	return flood_fill(start).size() == total


func _connectivity_pass(rng: RandomNumberGenerator) -> void:
	# Carve corridors from the reached set to any unreached floor region.
	for _i in 64:
		var reached: Dictionary = flood_fill(start)
		var target: Vector2i = Vector2i(-1, -1)
		for y in height:
			var row: Array = cells[y]
			for x in width:
				if row[x] == FLOOR and not reached.has(Vector2i(x, y)):
					target = Vector2i(x, y)
					break
			if target.x >= 0:
				break
		if target.x < 0:
			return
		var nearest: Vector2i = start
		var best: int = 1 << 30
		for c in reached.keys():
			var cc: Vector2i = c
			var d: int = absi(cc.x - target.x) + absi(cc.y - target.y)
			if d < best:
				best = d
				nearest = cc
		_carve_h(nearest.x, target.x, nearest.y)
		_carve_v(nearest.y, target.y, target.x)


func _farthest_floor(from: Vector2i) -> Vector2i:
	var reached: Dictionary = flood_fill(from)
	var best: Vector2i = from
	var best_d: int = -1
	for c in reached.keys():
		var cc: Vector2i = c
		var d: int = absi(cc.x - from.x) + absi(cc.y - from.y)
		if d > best_d:
			best_d = d
			best = cc
	return best
