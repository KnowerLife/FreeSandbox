extends SceneTree

const Game = preload("res://game.gd")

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
	# 1. Path length computed.
	var g := Game.new()
	check("path_length_positive", g.path_length > 0.0, "len=%f" % g.path_length)

	# 2. Constant speed independent of frame rate: 1s of ticks at 60Hz vs 30Hz.
	var g1 := Game.new()
	g1._spawn_enemy("grunt")
	var g2 := Game.new()
	g2._spawn_enemy("grunt")
	for i in 60:
		g1.tick(1.0 / 60.0)
	for i in 30:
		g2.tick(1.0 / 30.0)
	var p1: float = float(g1.enemies[0]["progress"])
	var p2: float = float(g2.enemies[0]["progress"])
	check("speed_frame_independent", absf(p1 - p2) < 0.5, "p1=%f p2=%f" % [p1, p2])

	# 3. Fast enemy carries leftover past waypoint (no stall at corner).
	var g3 := Game.new()
	g3._spawn_enemy("runner")
	# One big step should pass first waypoint without losing distance.
	var before: float = float(g3.enemies[0]["progress"])
	g3.tick(0.5)
	var after: float = float(g3.enemies[0]["progress"])
	check("waypoint_carry", absf(after - before - 110.0 * 0.5) < 0.5, "delta=%f" % (after - before))

	# 4. Leak costs a life.
	var g4 := Game.new()
	g4._spawn_enemy("grunt")
	var lives_before: int = g4.lives
	for i in 2000:
		g4.tick(1.0 / 60.0)
		if g4.lives < lives_before:
			break
	check("leak_costs_life", g4.lives < lives_before, "lives=%d" % g4.lives)

	# 5. Leak also costs bounty (gold).
	var g5 := Game.new()
	g5._spawn_enemy("grunt")
	var gold_before: int = g5.gold
	for i in 2000:
		g5.tick(1.0 / 60.0)
		if g5.gold < gold_before:
			break
	check("leak_costs_gold", g5.gold < gold_before, "gold=%d" % g5.gold)

	# 6. Build tower deducts cost.
	var g6 := Game.new()
	var ok6: bool = g6.build_tower(Vector2(100, 100), "first")
	check("build_deducts_gold", ok6 and g6.gold == 50, "gold=%d" % g6.gold)

	# 7. Build fails when broke.
	var g7 := Game.new()
	g7.gold = 10
	var ok7: bool = g7.build_tower(Vector2(100, 100), "first")
	check("build_fails_broke", not ok7 and g7.towers.is_empty(), "towers=%d" % g7.towers.size())

	# 8. Sell refunds 70%.
	var g8 := Game.new()
	g8.build_tower(Vector2(100, 100), "first")
	var refund: int = g8.sell_tower(0)
	check("sell_refund_70", refund == 35 and g8.towers.is_empty(), "refund=%d" % refund)

	# 9. Targeting "first" picks furthest progress.
	var g9 := Game.new()
	g9._spawn_enemy("grunt")
	g9._spawn_enemy("grunt")
	g9.enemies[0]["progress"] = 50.0
	g9.enemies[1]["progress"] = 120.0
	var tw9: Dictionary = {"pos": Vector2(160, 180), "range": 200.0, "damage": 1.0, "fire_rate": 1.0, "cooldown": 0.0, "mode": "first"}
	var t9: Dictionary = g9.acquire_target(tw9, "first")
	check("target_first", float(t9["progress"]) == 120.0, "got=%f" % float(t9["progress"]))

	# 10. Targeting "last" picks least progress.
	var t10: Dictionary = g9.acquire_target(tw9, "last")
	check("target_last", float(t10["progress"]) == 50.0, "got=%f" % float(t10["progress"]))

	# 11. Targeting "strongest" picks highest hp.
	var g11 := Game.new()
	g11.wave_index = 1
	g11._spawn_enemy("grunt")
	g11._spawn_enemy("tank")
	g11.enemies[0]["pos"] = Vector2(160, 180)
	g11.enemies[1]["pos"] = Vector2(160, 180)
	var tw11: Dictionary = {"pos": Vector2(160, 180), "range": 200.0, "damage": 1.0, "fire_rate": 1.0, "cooldown": 0.0, "mode": "strongest"}
	var t11: Dictionary = g11.acquire_target(tw11, "strongest")
	check("target_strongest", float(t11["hp"]) == 120.0, "got=%f" % float(t11["hp"]))

	# 12. Targeting "closest" picks nearest.
	var g12 := Game.new()
	g12._spawn_enemy("grunt")
	g12._spawn_enemy("grunt")
	g12.enemies[0]["pos"] = Vector2(160, 180)
	g12.enemies[1]["pos"] = Vector2(200, 180)
	var tw12: Dictionary = {"pos": Vector2(160, 180), "range": 200.0, "damage": 1.0, "fire_rate": 1.0, "cooldown": 0.0, "mode": "closest"}
	var t12: Dictionary = g12.acquire_target(tw12, "closest")
	check("target_closest", t12["pos"] == Vector2(160, 180), "got=%s" % str(t12["pos"]))

	# 13. Out-of-range returns empty.
	var g13 := Game.new()
	g13._spawn_enemy("grunt")
	g13.enemies[0]["pos"] = Vector2(600, 300)
	var tw13: Dictionary = {"pos": Vector2(0, 0), "range": 50.0, "damage": 1.0, "fire_rate": 1.0, "cooldown": 0.0, "mode": "first"}
	var t13: Dictionary = g13.acquire_target(tw13, "first")
	check("target_out_of_range", t13.is_empty(), "got=%s" % str(t13))

	# 14. Tower fires on cooldown and deals damage.
	var g14 := Game.new()
	g14._spawn_enemy("tank")
	g14.enemies[0]["pos"] = Vector2(160, 180)
	g14.build_tower(Vector2(160, 180), "first")
	var hp_before: float = float(g14.enemies[0]["hp"])
	g14.tick(1.0 / 60.0)
	check("tower_fires", float(g14.enemies[0]["hp"]) < hp_before, "hp=%f" % float(g14.enemies[0]["hp"]))

	# 15. Kill grants bounty.
	var g15 := Game.new()
	g15._spawn_enemy("grunt")
	g15.enemies[0]["pos"] = Vector2(160, 180)
	g15.enemies[0]["hp"] = 5.0
	g15.build_tower(Vector2(160, 180), "first")
	var gold_before15: int = g15.gold
	g15.tick(1.0 / 60.0)
	check("kill_grants_bounty", g15.gold > gold_before15, "gold=%d" % g15.gold)

	# 16. HP scales geometrically with wave.
	var g16 := Game.new()
	g16.wave_index = 1
	g16._spawn_enemy("grunt")
	var hp_w1: float = float(g16.enemies[0]["hp"])
	g16.wave_index = 3
	g16._spawn_enemy("grunt")
	var hp_w3: float = float(g16.enemies[1]["hp"])
	var expected: float = 30.0 * pow(1.15, 2.0)
	check("hp_scales_geometric", absf(hp_w3 - expected) < 0.01 and hp_w3 > hp_w1, "hp_w3=%f exp=%f" % [hp_w3, expected])

	# 17. Wave spawner spawns over time, not all at once.
	var g17 := Game.new()
	g17.start_next_wave()
	g17.tick(1.0 / 60.0)
	var spawned_early: int = g17.enemies.size()
	for i in 120:
		g17.tick(1.0 / 60.0)
	var spawned_later: int = g17.enemies.size()
	check("wave_spawns_over_time", spawned_early < spawned_later, "early=%d later=%d" % [spawned_early, spawned_later])

	# 18. Wave clear grants bonus and deactivates.
	var g18 := Game.new()
	g18.start_next_wave()
	g18._spawn_queue.clear()
	g18.enemies.clear()
	var gold_before18: int = g18.gold
	g18.tick(1.0 / 60.0)
	check("wave_clear_bonus", not g18.wave_active and g18.gold == gold_before18 + 20, "gold=%d active=%s" % [g18.gold, str(g18.wave_active)])

	# 19. Next-wave preview telegraphs composition.
	var g19 := Game.new()
	var preview: String = g19.next_wave_preview()
	check("next_wave_preview", preview.contains("grunt"), "preview=%s" % preview)

	# 20. Deterministic: same seed, same result.
	var g20a := Game.new()
	g20a.setup_demo()
	for i in 300:
		g20a.tick(1.0 / 60.0)
	var g20b := Game.new()
	g20b.setup_demo()
	for i in 300:
		g20b.tick(1.0 / 60.0)
	check("deterministic", g20a.gold == g20b.gold and g20a.lives == g20b.lives and g20a.enemies.size() == g20b.enemies.size(), "a=%d/%d/%d b=%d/%d/%d" % [g20a.gold, g20a.lives, g20a.enemies.size(), g20b.gold, g20b.lives, g20b.enemies.size()])

	print("DONE failed=", failed)
	quit(1 if failed > 0 else 0)
