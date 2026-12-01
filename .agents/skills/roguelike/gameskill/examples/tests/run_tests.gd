extends SceneTree

const Dungeon = preload("res://dungeon.gd")
const Fov = preload("res://fov.gd")
const Scheduler = preload("res://scheduler.gd")
const Loot = preload("res://loot.gd")
const RunState = preload("res://run_state.gd")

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
	# 1. Same seed -> same dungeon.
	var d1 := Dungeon.new(40, 22)
	var r1 := RandomNumberGenerator.new()
	r1.seed = 777
	d1.generate(r1)
	var d2 := Dungeon.new(40, 22)
	var r2 := RandomNumberGenerator.new()
	r2.seed = 777
	d2.generate(r2)
	var same: bool = true
	for y in 22:
		for x in 40:
			if d1.is_wall(x, y) != d2.is_wall(x, y):
				same = false
	check("same seed same dungeon", same, "layouts differ")

	# 2. Different seed -> different dungeon.
	var d3 := Dungeon.new(40, 22)
	var r3 := RandomNumberGenerator.new()
	r3.seed = 999
	d3.generate(r3)
	var diff: bool = false
	for y in 22:
		for x in 40:
			if d1.is_wall(x, y) != d3.is_wall(x, y):
				diff = true
	check("different seed different dungeon", diff, "layouts identical")

	# 3. Connectivity: all floor reachable (pitfall: disconnected dungeons).
	check("all floor connected", d1.all_floor_connected(), "flood fill missed cells")

	# 4. Start is floor.
	check("start is floor", d1.is_floor(d1.start.x, d1.start.y), "start on wall")

	# 5. Stairs reachable from start.
	var reached: Dictionary = d1.flood_fill(d1.start)
	check("stairs reachable", reached.has(d1.stairs), "stairs unreachable")

	# 6. Rooms exist.
	check("rooms generated", d1.rooms.size() > 0, "no rooms")

	# 7. FOV: origin visible.
	var fov := Fov.new()
	var vis: Dictionary = fov.compute(d1, d1.start, 7)
	check("fov origin visible", vis.has(d1.start), "origin not visible")

	# 8. FOV symmetry (pitfall: asymmetric FOV).
	var sym_ok: bool = true
	var checked: int = 0
	for c in vis.keys():
		var cc: Vector2i = c
		if d1.is_wall(cc.x, cc.y):
			continue
		var back: Dictionary = fov.compute(d1, cc, 7)
		checked += 1
		if not back.has(d1.start):
			sym_ok = false
			break
		if checked > 40:
			break
	check("fov symmetric", sym_ok, "A sees B but B does not see A")

	# 9. FOV respects radius.
	var far_ok: bool = true
	for c in vis.keys():
		var cc: Vector2i = c
		var dx: int = cc.x - d1.start.x
		var dy: int = cc.y - d1.start.y
		if dx * dx + dy * dy > 7 * 7:
			far_ok = false
	check("fov within radius", far_ok, "cell beyond radius visible")

	# 10. Scheduler: fast actor acts more often.
	var s := Scheduler.new()
	s.add_actor("slow", 50)
	s.add_actor("fast", 150)
	var counts: Dictionary = {"slow": 0, "fast": 0}
	for _i in 200:
		var a: Dictionary = s.next_actor()
		var n: String = a["name"]
		counts[n] = int(counts[n]) + 1
	var fast_n: int = counts["fast"]
	var slow_n: int = counts["slow"]
	check("fast acts more", fast_n > slow_n, "fast=%d slow=%d" % [fast_n, slow_n])

	# 11. Scheduler: equal speeds both act (pitfall: one actor starves).
	var s2 := Scheduler.new()
	s2.add_actor("a", 100)
	s2.add_actor("b", 100)
	var ca: int = 0
	var cb: int = 0
	for _i in 100:
		var a: Dictionary = s2.next_actor()
		if a["name"] == "a":
			ca += 1
		else:
			cb += 1
	check("equal speeds both act", ca > 0 and cb > 0, "a=%d b=%d" % [ca, cb])

	# 12. Scheduler: energy never negative after action.
	var s3 := Scheduler.new()
	s3.add_actor("x", 100)
	var neg: bool = false
	for _i in 50:
		s3.next_actor()
		for a in s3.actors:
			var d: Dictionary = a
			if int(d["energy"]) < 0:
				neg = true
	check("energy non-negative", not neg, "energy went negative")

	# 13. Loot: deterministic with same seed.
	var l1 := Loot.new()
	l1.add("nothing", 60)
	l1.add("coin", 25)
	l1.add("potion", 10)
	l1.add("scroll", 5, 3)
	var lr1 := RandomNumberGenerator.new()
	lr1.seed = 42
	var lr2 := RandomNumberGenerator.new()
	lr2.seed = 42
	var same_loot: bool = true
	for _i in 30:
		if l1.roll(lr1, 1) != l1.roll(lr2, 1):
			same_loot = false
	check("loot deterministic", same_loot, "rolls differ")

	# 14. Loot: depth gating (scroll only at depth >= 3).
	var lr3 := RandomNumberGenerator.new()
	lr3.seed = 1
	var early_scroll: bool = false
	for _i in 200:
		if l1.roll(lr3, 1) == "scroll":
			early_scroll = true
	check("loot depth gated", not early_scroll, "scroll dropped at depth 1")

	# 15. Loot: all rolls are valid ids.
	var lr4 := RandomNumberGenerator.new()
	lr4.seed = 5
	var valid: bool = true
	for _i in 100:
		var id: String = l1.roll(lr4, 5)
		if id != "nothing" and id != "coin" and id != "potion" and id != "scroll":
			valid = false
	check("loot valid ids", valid, "unknown id rolled")

	# 16. Permadeath: run state wiped, profile survives.
	var run := RunState.new()
	run.start_run(123)
	run.depth = 4
	run.die()
	check("permadeath wipes run", run.run_seed == 0 and run.depth == 0 and not run.alive, "run not wiped")
	check("profile survives death", run.profile_best_depth == 4, "best depth lost")

	# 17. New run after death is fresh.
	run.start_run(555)
	check("new run fresh", run.alive and run.depth == 1 and run.hp == 10 and run.run_seed == 555, "run not reset")

	quit(1 if failed > 0 else 0)
