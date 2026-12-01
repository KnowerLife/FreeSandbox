extends SceneTree

const Gen = preload("res://gen.gd")

var failed: int = 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func _initialize() -> void:
	_run()

func _run() -> void:
	# 1. Determinism: same seed -> same heightmap
	var h1: Array = Gen.heightmap(32, 32, 42)
	var h2: Array = Gen.heightmap(32, 32, 42)
	check("heightmap deterministic", h1 == h2, "same seed differs")

	# 2. Different seed -> different heightmap
	var h3: Array = Gen.heightmap(32, 32, 43)
	check("heightmap seed-sensitive", h1 != h3, "different seeds equal")

	# 3. fBm normalized into 0..1
	var n := FastNoiseLite.new()
	n.seed = 1
	var v: float = Gen.fbm(n, 3.7, 4.2)
	check("fbm in 0..1", v >= 0.0 and v <= 1.0, "got %f" % v)

	# 4. fbm not flat at integer coords (pitfall: flat noise)
	var fa: float = Gen.fbm(n, 0.0, 0.0)
	var fb: float = Gen.fbm(n, 5.0, 5.0)
	check("fbm varies at integers", absf(fa - fb) > 0.001, "flat at integer coords")

	# 5. Biomes decorrelated: elevation and moisture use different seeds
	var biomes: Array = Gen.biomes_from(h1, 42)
	var has_variety: bool = false
	var first: int = biomes[0][0]
	for row in biomes:
		for bv in row:
			if bv != first:
				has_variety = true
	check("biomes have variety", has_variety, "all same biome")

	# 6. Biome lookup thresholds
	check("biome ocean", Gen.biome(0.05, 0.5) == 0, "not ocean")
	check("biome snow", Gen.biome(0.9, 0.9) == 5, "not snow")
	check("biome desert", Gen.biome(0.3, 0.05) == 2, "not desert")

	# 7. Caves deterministic
	var c1: Array = Gen.caves(32, 24, 7)
	var c2: Array = Gen.caves(32, 24, 7)
	check("caves deterministic", c1 == c2, "same seed differs")

	# 8. Caves connectivity (pitfall: no connectivity check)
	var floors: int = 0
	var start := Vector2i(-1, -1)
	for y in c1.size():
		for x in c1[0].size():
			if c1[y][x] == 1:
				floors += 1
				if start.x < 0:
					start = Vector2i(x, y)
	var reach: Dictionary = Gen.reachable_floor(c1, start)
	check("caves connected", reach.size() == floors, "reach %d of %d" % [reach.size(), floors])

	# 9. Caves have solid border
	var border_ok: bool = true
	for x in c1[0].size():
		if c1[0][x] != 0 or c1[c1.size() - 1][x] != 0:
			border_ok = false
	check("caves solid border", border_ok, "border has floor")

	# 10. BSP rooms deterministic and non-overlapping
	var r1: Array = Gen.bsp_rooms(48, 32, 11)
	var r2: Array = Gen.bsp_rooms(48, 32, 11)
	check("bsp deterministic", r1 == r2, "same seed differs")
	var overlap: bool = false
	for i in r1.size():
		for j in range(i + 1, r1.size()):
			var a: Rect2i = r1[i]
			var b: Rect2i = r1[j]
			if a.intersects(b):
				overlap = true
	check("bsp rooms non-overlapping", not overlap, "rooms overlap")

	# 11. BSP bounded attempts: rooms count reasonable
	check("bsp produces rooms", r1.size() >= 4, "only %d rooms" % r1.size())

	# 12. Poisson disk min distance (pitfall: clumping)
	var pts: Array = Gen.poisson_disk(40, 30, 3.0, 5)
	var min_d: float = 999.0
	for i in pts.size():
		for j in range(i + 1, pts.size()):
			var a: Vector2 = pts[i]
			var b: Vector2 = pts[j]
			min_d = minf(min_d, a.distance_to(b))
	check("poisson min distance", min_d >= 3.0 - 0.001, "min %f" % min_d)
	check("poisson has points", pts.size() > 5, "only %d" % pts.size())

	# 13. Poisson deterministic
	var pts2: Array = Gen.poisson_disk(40, 30, 3.0, 5)
	check("poisson deterministic", pts == pts2, "same seed differs")

	# 14. WFC deterministic
	var w1: Array = Gen.wfc(12, 10, 3)
	var w2: Array = Gen.wfc(12, 10, 3)
	check("wfc deterministic", w1 == w2, "same seed differs")

	# 15. WFC constraint satisfaction: no floor next to empty
	var wfc_ok: bool = true
	for y in w1.size():
		for x in w1[0].size():
			if w1[y][x] == 1:
				for d in Gen.DIRS:
					var nx: int = x + d.x
					var ny: int = y + d.y
					if nx < 0 or ny < 0 or nx >= w1[0].size() or ny >= w1.size():
						continue
					if w1[ny][nx] == 0:
						wfc_ok = false
	check("wfc constraints", wfc_ok, "floor next to empty")

	# 16. WFC produces a full grid
	check("wfc full grid", w1.size() == 10 and w1[0].size() == 12, "wrong size")

	# 17. Weighted pick sanity: floor weight > wall weight in output
	var floors_w: int = 0
	var walls_w: int = 0
	for row in w1:
		for t in row:
			if t == 1: floors_w += 1
			elif t == 2: walls_w += 1
	check("wfc weight mix", floors_w > walls_w, "floors %d walls %d" % [floors_w, walls_w])

	# 18. RNG state save/resume
	var rng := RandomNumberGenerator.new()
	rng.seed = 99
	var x1: int = rng.randi()
	var saved: int = rng.state
	var x2: int = rng.randi()
	rng.state = saved
	var x3: int = rng.randi()
	check("rng state resume", x2 == x3, "state not resumable")

	quit(1 if failed > 0 else 0)
