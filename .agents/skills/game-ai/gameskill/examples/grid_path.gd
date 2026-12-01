extends RefCounted

# A* on a grid via AStarGrid2D (8-way, octile heuristic, no corner cutting).

var astar: AStarGrid2D
var cols: int
var rows: int

func _init(c: int, r: int) -> void:
	cols = c
	rows = r
	astar = AStarGrid2D.new()
	astar.region = Rect2i(0, 0, c, r)
	astar.cell_size = Vector2(1, 1)
	astar.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	astar.default_compute_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	astar.default_estimate_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	astar.update()

func set_solid(p: Vector2i) -> void:
	if astar.is_in_boundsv(p):
		astar.set_point_solid(p, true)

func is_solid(p: Vector2i) -> bool:
	if not astar.is_in_boundsv(p):
		return true
	return astar.is_point_solid(p)

func find_path(from: Vector2i, to: Vector2i) -> Array[Vector2i]:
	var out: Array[Vector2i] = []
	if not astar.is_in_boundsv(from) or not astar.is_in_boundsv(to):
		return out
	if astar.is_point_solid(from) or astar.is_point_solid(to):
		return out
	var raw := astar.get_id_path(from, to)
	for p in raw:
		out.append(p)
	return out

# Octile heuristic (matches 8-way movement with sqrt(2) diagonals).
static func octile(a: Vector2i, b: Vector2i) -> float:
	var dx := absi(a.x - b.x)
	var dy := absi(a.y - b.y)
	return float(dx + dy) + (sqrt(2.0) - 2.0) * float(mini(dx, dy))

# Line of sight on the grid (Bresenham-ish sampling).
func has_line_of_sight(a: Vector2i, b: Vector2i) -> bool:
	var steps := maxi(absi(b.x - a.x), absi(b.y - a.y))
	if steps == 0:
		return true
	for i in range(1, steps):
		var f := float(i) / float(steps)
		var x := int(round(lerpf(float(a.x), float(b.x), f)))
		var y := int(round(lerpf(float(a.y), float(b.y), f)))
		if is_solid(Vector2i(x, y)):
			return false
	return true
