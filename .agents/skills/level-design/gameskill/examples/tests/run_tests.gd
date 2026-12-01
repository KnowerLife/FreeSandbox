# Headless checks for the level-design example: the metric formulas are
# compared with a real CharacterBody2D at 60 Hz.
# godot --headless --fixed-fps 60 --path . -s tests/run_tests.gd
extends SceneTree

var passed := 0
var failed := 0

func check(name: String, ok: bool, detail := "") -> void:
	if ok:
		passed += 1
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func ticks(n: int) -> void:
	for i in n:
		await physics_frame

# Runs at the gap from a run-up, jumps on the last floor pixel, reports landing.
func try_gap(gap: float, offset: Vector2) -> bool:
	var level: Node2D = load("res://main.tscn").instantiate()
	level.position = offset
	root.add_child(level)
	var edge := 0.0
	level.gap_course(edge, gap)
	var r: CharacterBody2D = load("res://runner.gd").new()
	r.position = offset + Vector2(edge - 300.0, level.FLOOR_Y - 1.0)
	root.add_child(r)
	await ticks(3)
	while r.global_position.x < offset.x + edge - Metrics.RUN_SPEED / 60.0:
		await ticks(1)
	r.jump()
	var landed := false
	await ticks(2)
	for i in 120:
		await ticks(1)
		if r.is_on_floor():
			landed = r.global_position.x > offset.x + edge + gap
			break
		if r.global_position.y > offset.y + level.FLOOR_Y + 40.0:
			break    # fell into the gap
	r.queue_free()
	level.queue_free()
	return landed

func _initialize() -> void:
	check("MAX_JUMP_H is 90 and AIR_TIME is about 0.86 s", is_equal_approx(Metrics.MAX_JUMP_H, 90.0) and absf(Metrics.AIR_TIME - 0.857) < 0.001)
	check("MAX_JUMP_DIST is about 206 and SAFE_GAP 70% of it", absf(Metrics.MAX_JUMP_DIST - 205.7) < 0.1 and is_equal_approx(Metrics.SAFE_GAP, Metrics.MAX_JUMP_DIST * 0.7))

	# Measure a real jump on flat ground.
	var level: Node2D = load("res://main.tscn").instantiate()
	root.add_child(level)
	level.build_floor(-2000, 4000)
	var r: CharacterBody2D = load("res://runner.gd").new()
	r.position = Vector2(0, level.FLOOR_Y - 1.0)
	root.add_child(r)
	await ticks(5)
	r.peak_y = INF
	r.jump()
	var start: Vector2 = r.global_position
	var air := 0
	await ticks(1)
	while not r.is_on_floor() and air < 200:
		await ticks(1)
		air += 1
	var height: float = start.y - r.peak_y
	var dist: float = r.global_position.x - start.x
	print("INFO measured height %.1f px, distance %.1f px, air %d ticks" % [height, dist, air])
	check("measured jump height is within 5% of MAX_JUMP_H", absf(height - Metrics.MAX_JUMP_H) / Metrics.MAX_JUMP_H < 0.05, "%.1f" % height)
	check("measured air time is within 3 ticks of AIR_TIME", absi(air - int(round(Metrics.AIR_TIME * 60))) <= 3, "%d ticks" % air)
	check("measured running jump distance is within 5% of MAX_JUMP_DIST", absf(dist - Metrics.MAX_JUMP_DIST) / Metrics.MAX_JUMP_DIST < 0.05, "%.1f" % dist)
	r.queue_free()
	level.queue_free()
	await ticks(2)

	# Gap ladder.
	check("a SAFE_GAP gap is cleared", await try_gap(Metrics.SAFE_GAP, Vector2(0, 2000)))
	check("a HARD_GAP gap is cleared (jumping from the edge)", await try_gap(Metrics.HARD_GAP, Vector2(0, 4000)))
	check("a gap of MAX_JUMP_DIST + 20 is impossible", not await try_gap(Metrics.MAX_JUMP_DIST + 20.0, Vector2(0, 6000)))

	# Pattern 2.
	check("the example beat table rises with rest dips (sawtooth)", LevelData.pacing_ok(LevelData.BEATS))
	var flat := [{"intensity": 0.8}, {"intensity": 0.9}, {"intensity": 0.85}, {"intensity": 1.0}]
	check("a flatline-high table is flagged", not LevelData.pacing_ok(flat))

	# Pattern 3.
	check("the skill's room table soft-locks: no room grants red_key", not LevelData.goal_reachable(LevelData.ROOMS, "entry", "boss"))
	var fixed: Dictionary = LevelData.ROOMS.duplicate(true)
	fixed["side_room"]["grants"] = "double_jump"
	fixed["vista"]["grants"] = "red_key"
	check("granting red_key in vista makes the boss reachable", LevelData.goal_reachable(fixed, "entry", "boss"))
	check("vista is reachable only through the side room's double jump", LevelData.goal_reachable(LevelData.ROOMS, "entry", "vista"))
	var no_dj: Dictionary = LevelData.ROOMS.duplicate(true)
	no_dj["side_room"].erase("grants")
	check("without the double jump the vista is gated off", not LevelData.goal_reachable(no_dj, "entry", "vista"))

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
