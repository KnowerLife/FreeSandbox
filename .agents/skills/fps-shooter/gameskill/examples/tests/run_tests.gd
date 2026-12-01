extends SceneTree

const Shooting = preload("res://shooting.gd")
const Health = preload("res://health.gd")
const EnemyAI = preload("res://enemy_ai.gd")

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
	# Falloff
	check("falloff_full_near", is_equal_approx(Shooting.falloff(10.0), 1.0), "expected 1.0")
	check("falloff_floor_far", is_equal_approx(Shooting.falloff(80.0), 0.4), "expected 0.4")
	var mid: float = Shooting.falloff(40.0)
	check("falloff_mid_lerp", mid > 0.4 and mid < 1.0, "got %f" % mid)

	# Headshot
	var body: float = Shooting.damage_for(20.0, 10.0, false)
	var head: float = Shooting.damage_for(20.0, 10.0, true)
	check("headshot_double", is_equal_approx(head, body * 2.0), "head %f body %f" % [head, body])

	# TTK
	check("ttk_shots", Shooting.shots_to_kill(100.0, 20.0) == 5, "expected 5")
	check("ttk_seconds", is_equal_approx(Shooting.ttk_seconds(100.0, 20.0, 10.0), 0.4), "expected 0.4")

	# Spread: first shot accurate
	var s := Shooting.new()
	var dir := Vector3(0.0, 0.0, -1.0)
	var first: Vector3 = s.apply_spread(dir, s.current_spread)
	check("first_shot_accurate", first.is_equal_approx(dir), "spread should be 0")

	# Spread grows and recovers
	s.on_fire()
	check("spread_grows", s.current_spread > 0.0, "spread did not grow")
	for i in 20:
		s.tick(0.1)
	check("spread_recovers", is_equal_approx(s.current_spread, 0.0), "spread did not recover")

	# Recoil pattern is fixed and recoverable
	var s2 := Shooting.new()
	s2.on_fire()
	var kick1: float = s2.recoil_offset
	s2.on_fire()
	var kick2: float = s2.recoil_offset
	check("recoil_pattern_fixed", kick2 > kick1, "recoil should accumulate")
	s2.tick(1.0)
	check("recoil_recovers", s2.recoil_offset < kick2, "recoil did not decay")

	# Pattern resets after pause
	var s3 := Shooting.new()
	s3.on_fire()
	s3.on_fire()
	s3.tick(1.0)
	check("pattern_resets", s3.shot_index == 0, "shot_index should reset")

	# Health
	var hp := Health.new()
	hp.max_hp = 100.0
	hp._ready()
	hp.take_damage(30.0)
	check("health_damage", is_equal_approx(hp.hp, 70.0), "got %f" % hp.hp)
	hp.take_damage(200.0)
	check("health_clamp_dead", hp.is_dead() and is_equal_approx(hp.hp, 0.0), "hp should clamp to 0")

	# Enemy AI state machine
	var ai := EnemyAI.new()
	var self_pos := Vector3.ZERO
	var target_pos := Vector3(5.0, 0.0, 0.0)
	ai.update(0.1, target_pos, self_pos, true)
	check("ai_alert_on_sight", ai.state == EnemyAI.State.ALERT, "expected ALERT")
	ai.update(0.3, target_pos, self_pos, true)
	check("ai_attack_after_delay", ai.state == EnemyAI.State.ATTACK, "expected ATTACK")
	ai.update(0.1, target_pos, self_pos, false)
	check("ai_search_on_lost_los", ai.state == EnemyAI.State.SEARCH, "expected SEARCH")

	# Physics raycast: await frames, exclude player, hit target
	await _physics_raycast_test()

	print("DONE failed=", failed)
	quit(1 if failed > 0 else 0)


func _physics_raycast_test() -> void:
	var scene: Node = load("res://main.tscn").instantiate()
	root.add_child(scene)
	await physics_frame
	await physics_frame
	var space: PhysicsDirectSpaceState3D = scene.get_world_3d().direct_space_state
	var origin := Vector3(0.0, 1.6, 8.0)
	var target := Vector3(0.0, 1.0, -10.0)
	var dir: Vector3 = (target - origin).normalized()
	var params := PhysicsRayQueryParameters3D.create(origin, origin + dir * 100.0)
	params.exclude = [scene.player.get_rid()]
	params.collide_with_areas = true
	var hit: Dictionary = space.intersect_ray(params)
	check("raycast_hits_target", not hit.is_empty(), "ray missed")
	if not hit.is_empty():
		var collider: Object = hit.get("collider")
		check("raycast_excludes_player", collider != scene.player, "hit the player")
		check("raycast_hit_has_health", collider != null and collider.has_node("Health"), "no Health node")

	# Pitfall: ray starting inside collider not reported unless hit_from_inside
	var inside_params := PhysicsRayQueryParameters3D.create(Vector3(0.0, 1.0, -10.0), Vector3(0.0, 1.0, -9.0))
	inside_params.exclude = [scene.player.get_rid()]
	var inside_hit: Dictionary = space.intersect_ray(inside_params)
	check("ray_inside_not_reported", inside_hit.is_empty(), "inside collider should not be hit by default")

	scene.queue_free()
	await physics_frame
