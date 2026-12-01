extends RefCounted

# Engine-neutral generators. All take a seed; all deterministic.

const DIRS: Array = [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]

# --- Noise / biomes ---

static func _make_noise(seed_val: int) -> FastNoiseLite:
	var n := FastNoiseLite.new()
	n.seed = seed_val
	n.noise_type = FastNoiseLite.TYPE_SIMPLEX
	n.frequency = 0.05
	return n

static func fbm(n: FastNoiseLite, x: float, y: float, octaves: int = 5, lacunarity: float = 2.0, gain: float = 0.5) -> float:
	var total: float = 0.0
	var amp: float = 1.0
	var freq: float = 1.0
	var norm: float = 0.0
	for i in octaves:
		# per-octave offset keeps octaves independent
		total += amp * n.get_noise_2d(x * freq + float(i) * 5.3, y * freq + float(i) * 9.1)
		norm += amp
		amp *= gain
		freq *= lacunarity
	return (total / norm) * 0.5 + 0.5  # -1..1 -> 0..1

static func heightmap(w: int, h: int, seed_val: int) -> Array:
	var n := _make_noise(seed_val)
	var out: Array = []
	for y in h:
		var row: Array = []
		for x in w:
			var e: float = fbm(n, float(x), float(y))
			e = pow(e, 2.2)  # carve valleys
			row.append(e)
		out.append(row)
	return out

static func biomes_from(hm: Array, seed_val: int) -> Array:
	var h: int = hm.size()
	var w: int = 0 if h == 0 else hm[0].size()
	var mn := _make_noise(seed_val + 7919)  # different seed for moisture
	var out: Array = []
	for y in h:
		var row: Array = []
		for x in w:
			var e: float = hm[y][x]
			var m: float = fbm(mn, float(x), float(y)) * 0.5 + 0.5
			row.append(biome(e, m))
		out.append(row)
	return out

static func biome(e: float, m: float) -> int:
	if e < 0.10: return 0  # ocean
	if e < 0.12: return 1  # beach
	if e > 0.80: return 5 if m > 0.5 else 4  # snow / tundra
	if e > 0.60: return 7 if m > 0.66 else 6  # taiga / shrubland
	if m < 0.16: return 2  # desert
	if m < 0.50: return 3  # grassland
	return 8  # forest

static func biome_color(b: int) -> Color:
	match b:
		0: return Color(0.1, 0.2, 0.5)
		1: return Color(0.9, 0.85, 0.6)
		2: return Color(0.85, 0.75, 0.4)
		3: return Color(0.4, 0.7, 0.3)
		4: return Color(0.6, 0.6, 0.6)
		5: return Color(0.95, 0.95, 1.0)
		6: return Color(0.5, 0.6, 0.35)
		7: return Color(0.2, 0.45, 0.25)
		8: return Color(0.15, 0.55, 0.2)
	return Color.MAGENTA

# --- Cellular automata caves ---

static func caves(w: int, h: int, seed_val: int) -> Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_val
	var grid: Array = []
	for y in h:
		var row: Array = []
		for x in w:
			var border: bool = x == 0 or y == 0 or x == w - 1 or y == h - 1
			row.append(0 if border or rng.randf() < 0.45 else 1)
		grid.append(row)
	for s in 4:
		grid = _smooth(grid, w, h)
	_fix_connectivity(grid, w, h)
	return grid

static func _smooth(grid: Array, w: int, h: int) -> Array:
	var out: Array = []
	for y in h:
		var row: Array = []
		for x in w:
			if x == 0 or y == 0 or x == w - 1 or y == h - 1:
				row.append(0)
				continue
			var walls: int = 0
			for dy in [-1, 0, 1]:
				for dx in [-1, 0, 1]:
					if dx == 0 and dy == 0:
						continue
					if grid[y + dy][x + dx] == 0:
						walls += 1
			row.append(0 if walls >= 5 else 1)
		out.append(row)
	return out

static func _fix_connectivity(grid: Array, w: int, h: int) -> void:
	# Keep only the largest floor region; fill the rest as wall.
	var seen: Dictionary = {}
	var best: Array = []
	for y in h:
		for x in w:
			if grid[y][x] == 1 and not seen.has(Vector2i(x, y)):
				var region: Array = _flood(grid, w, h, x, y, seen)
				if region.size() > best.size():
					best = region
	var keep: Dictionary = {}
	for p in best:
		keep[p] = true
	for y in h:
		for x in w:
			if grid[y][x] == 1 and not keep.has(Vector2i(x, y)):
				grid[y][x] = 0

static func _flood(grid: Array, w: int, h: int, sx: int, sy: int, seen: Dictionary) -> Array:
	var out: Array = []
	var stack: Array = [Vector2i(sx, sy)]
	while not stack.is_empty():
		var p: Vector2i = stack.pop_back()
		if seen.has(p):
			continue
		if p.x < 0 or p.y < 0 or p.x >= w or p.y >= h:
			continue
		if grid[p.y][p.x] == 0:
			continue
		seen[p] = true
		out.append(p)
		for d in DIRS:
			stack.append(p + d)
	return out

static func reachable_floor(grid: Array, start: Vector2i) -> Dictionary:
	var h: int = grid.size()
	var w: int = 0 if h == 0 else grid[0].size()
	var seen: Dictionary = {}
	_flood(grid, w, h, start.x, start.y, seen)
	return seen

# --- BSP rooms ---

static func bsp_rooms(w: int, h: int, seed_val: int) -> Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_val
	var rooms: Array = []
	_bsp_split(Rect2i(1, 1, w - 2, h - 2), rng, 4, 8, rooms)
	return rooms

static func _bsp_split(node: Rect2i, rng: RandomNumberGenerator, depth: int, min_size: int, rooms: Array) -> void:
	if depth == 0 or (node.size.x < min_size * 2 and node.size.y < min_size * 2):
		var rw: int = rng.randi_range(3, maxi(3, node.size.x - 2))
		var rh: int = rng.randi_range(3, maxi(3, node.size.y - 2))
		var rx: int = node.position.x + rng.randi_range(0, maxi(0, node.size.x - rw))
		var ry: int = node.position.y + rng.randi_range(0, maxi(0, node.size.y - rh))
		rooms.append(Rect2i(rx, ry, rw, rh))
		return
	if node.size.x > node.size.y:
		var cut: int = rng.randi_range(min_size, node.size.x - min_size)
		_bsp_split(Rect2i(node.position.x, node.position.y, cut, node.size.y), rng, depth - 1, min_size, rooms)
		_bsp_split(Rect2i(node.position.x + cut, node.position.y, node.size.x - cut, node.size.y), rng, depth - 1, min_size, rooms)
	else:
		var cut: int = rng.randi_range(min_size, node.size.y - min_size)
		_bsp_split(Rect2i(node.position.x, node.position.y, node.size.x, cut), rng, depth - 1, min_size, rooms)
		_bsp_split(Rect2i(node.position.x, node.position.y + cut, node.size.x, node.size.y - cut), rng, depth - 1, min_size, rooms)

# --- Poisson disk sampling (Bridson) ---

static func poisson_disk(w: int, h: int, min_dist: float, seed_val: int) -> Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_val
	var cell: float = min_dist / sqrt(2.0)
	var gw: int = int(ceil(float(w) / cell))
	var gh: int = int(ceil(float(h) / cell))
	var grid: Array = []
	for y in gh:
		var row: Array = []
		for x in gw:
			row.append(-1)
		grid.append(row)
	var pts: Array = []
	var active: Array = []
	var first := Vector2(rng.randf_range(0.0, float(w)), rng.randf_range(0.0, float(h)))
	pts.append(first)
	active.append(0)
	grid[int(first.y / cell)][int(first.x / cell)] = 0
	var k: int = 30
	while not active.is_empty():
		var idx: int = rng.randi_range(0, active.size() - 1)
		var pi: int = active[idx]
		var p: Vector2 = pts[pi]
		var found: bool = false
		for _try in k:
			var ang: float = rng.randf() * TAU
			var rad: float = rng.randf_range(min_dist, 2.0 * min_dist)
			var cand := p + Vector2(cos(ang), sin(ang)) * rad
			if cand.x < 0.0 or cand.y < 0.0 or cand.x >= float(w) or cand.y >= float(h):
				continue
			if _poisson_ok(grid, gw, gh, cell, pts, cand, min_dist):
				grid[int(cand.y / cell)][int(cand.x / cell)] = pts.size()
				pts.append(cand)
				active.append(pts.size() - 1)
				found = true
				break
		if not found:
			active.remove_at(idx)
	return pts

static func _poisson_ok(grid: Array, gw: int, gh: int, cell: float, pts: Array, cand: Vector2, min_dist: float) -> bool:
	var gx: int = int(cand.x / cell)
	var gy: int = int(cand.y / cell)
	for yy in range(maxi(0, gy - 2), mini(gh, gy + 3)):
		for xx in range(maxi(0, gx - 2), mini(gw, gx + 3)):
			var pi: int = grid[yy][xx]
			if pi >= 0:
				var q: Vector2 = pts[pi]
				if q.distance_squared_to(cand) < min_dist * min_dist:
					return false
	return true

# --- Tiny WFC (3 tiles: 0=empty, 1=floor, 2=wall) ---

static func _wfc_allowed() -> Dictionary:
	# Symmetric adjacency: floor<->floor, wall<->wall, floor<->wall, empty<->anything.
	var a: Dictionary = {}
	for t in [0, 1, 2]:
		for d in 4:
			a[Vector2i(t, d)] = [0, 1, 2]
	# Restrict: floor only next to floor or wall; wall only next to wall or floor.
	a[Vector2i(1, 0)] = [1, 2]
	a[Vector2i(1, 1)] = [1, 2]
	a[Vector2i(1, 2)] = [1, 2]
	a[Vector2i(1, 3)] = [1, 2]
	a[Vector2i(2, 0)] = [1, 2]
	a[Vector2i(2, 1)] = [1, 2]
	a[Vector2i(2, 2)] = [1, 2]
	a[Vector2i(2, 3)] = [1, 2]
	return a

static func wfc(w: int, h: int, seed_val: int) -> Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_val
	var weights: Dictionary = {0: 1.0, 1: 4.0, 2: 2.0}
	var allowed: Dictionary = _wfc_allowed()
	for _restart in 20:
		var cells: Array = []
		for y in h:
			var row: Array = []
			for x in w:
				row.append([0, 1, 2])
			cells.append(row)
		var failed: bool = false
		while not failed:
			var best_n: int = 99
			var best: Array = []
			for y in h:
				for x in w:
					var n: int = cells[y][x].size()
					if n > 1:
						if n < best_n:
							best_n = n
							best = [Vector2i(x, y)]
						elif n == best_n:
							best.append(Vector2i(x, y))
			if best.is_empty():
				var out: Array = []
				for y in h:
					var row: Array = []
					for x in w:
						row.append(cells[y][x][0])
					out.append(row)
				return out
			var pick: Vector2i = best[rng.randi_range(0, best.size() - 1)]
			var opts: Array = cells[pick.y][pick.x].duplicate()
			opts.sort()
			var wts: Array = []
			for t in opts:
				wts.append(weights[t])
			var chosen: int = opts[rng.rand_weighted(PackedFloat32Array(wts))]
			cells[pick.y][pick.x] = [chosen]
			var stack: Array = [pick]
			while not stack.is_empty() and not failed:
				var c: Vector2i = stack.pop_back()
				for d in 4:
					var dv: Vector2i = DIRS[d]
					var nx: int = c.x + dv.x
					var ny: int = c.y + dv.y
					if nx < 0 or ny < 0 or nx >= w or ny >= h:
						continue
					var support: Dictionary = {}
					for t in cells[c.y][c.x]:
						for s in allowed[Vector2i(t, d)]:
							support[s] = true
					var narrowed: Array = []
					for t in cells[ny][nx]:
						if support.has(t):
							narrowed.append(t)
					if narrowed.size() != cells[ny][nx].size():
						if narrowed.is_empty():
							failed = true
							break
						cells[ny][nx] = narrowed
						stack.append(Vector2i(nx, ny))
	return []

static func tile_color(t: int) -> Color:
	match t:
		0: return Color(0.1, 0.1, 0.15)
		1: return Color(0.7, 0.7, 0.75)
		2: return Color(0.3, 0.3, 0.4)
	return Color.MAGENTA
