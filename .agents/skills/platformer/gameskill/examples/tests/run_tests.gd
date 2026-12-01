extends SceneTree

const Player = preload("res://player.gd")
const Hazard = preload("res://hazard.gd")

var failed: int = 0
var passed: int = 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		passed += 1
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func _initialize() -> void:
	_run.call_deferred()

func _make_floor(parent: Node, pos: Vector2, size: Vector2) -> StaticBody2D:
	var b := StaticBody2D.new()
	b.position = pos
	var cs := CollisionShape2D.new()
	var sh := RectangleShape2D.new()
	sh.size = size
	cs.shape = sh
	b.add_child(cs)
	parent.add_child(b)
	return b

func _make_player(parent: Node, pos: Vector2) -> CharacterBody2D:
	var p: CharacterBody2D = Player.new()
	p.position = pos
	var cs := CollisionShape2D.new()
	var sh := RectangleShape2D.new()
	sh.size = Vector2(16, 24)
	cs.shape = sh
	p.add_child(cs)
	parent.add_child(p)
	return p

func _walk_off(player: CharacterBody2D) -> int:
	# Floor top is y = 320 and ends at x = 640; the body is 16x24.
	player.global_position = Vector2(600, 307)
	player.velocity = Vector2.ZERO
	for i in 4:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	player.velocity.x = player.RUN_SPEED
	for i in 60:
		player.step(1.0 / 60.0, 1.0, false, false)
		await physics_frame
		if not player.on_floor:
			return i
	return -1

func _run() -> void:
	# --- Formula checks ---
	var p0: CharacterBody2D = Player.new()
	var expected_g: float = (2.0 * p0.JUMP_HEIGHT) / (p0.TIME_TO_APEX * p0.TIME_TO_APEX)
	check("gravity from height/time", absf(p0.rise_gravity - expected_g) < 0.01, "got %f want %f" % [p0.rise_gravity, expected_g])
	var expected_v: float = -(2.0 * p0.JUMP_HEIGHT) / p0.TIME_TO_APEX
	check("jump velocity from height/time", absf(p0.jump_velocity - expected_v) < 0.01, "got %f want %f" % [p0.jump_velocity, expected_v])
	check("fall gravity heavier than rise", p0.fall_gravity > p0.rise_gravity * 1.5, "fall=%f rise=%f" % [p0.fall_gravity, p0.rise_gravity])
	p0.free()

	# --- Level: floor, wall, gap ---
	var world := Node2D.new()
	root.add_child(world)
	_make_floor(world, Vector2(320, 340), Vector2(640, 40))
	_make_floor(world, Vector2(560, 260), Vector2(20, 160))  # wall

	var player: CharacterBody2D = _make_player(world, Vector2(200, 300))
	# Let it settle on floor.
	for i in 10:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	check("player rests on floor", player.on_floor, "on_floor=%s" % player.on_floor)

	# --- Measured jump height vs formula ---
	var start_y: float = player.global_position.y
	var min_y: float = start_y
	player.step(1.0 / 60.0, 0.0, true, true)
	await physics_frame
	for i in 60:
		player.step(1.0 / 60.0, 0.0, false, true)
		await physics_frame
		if player.global_position.y < min_y:
			min_y = player.global_position.y
		if player.on_floor and i > 5:
			break
	var measured: float = start_y - min_y
	# Discrete integration lands a few percent short; allow 15%.
	var target: float = player.JUMP_HEIGHT
	check("measured jump height near formula", measured > target * 0.80 and measured < target * 1.15, "measured=%f target=%f" % [measured, target])

	# --- Short hop lower than full jump ---
	for i in 10:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	var sy: float = player.global_position.y
	var smin: float = sy
	player.step(1.0 / 60.0, 0.0, true, true)
	await physics_frame
	player.notify_jump_release()
	for i in 60:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
		if player.global_position.y < smin:
			smin = player.global_position.y
		if player.on_floor and i > 5:
			break
	var short_h: float = sy - smin
	check("short hop lower than full jump", short_h < measured * 0.85, "short=%f full=%f" % [short_h, measured])

	# --- Coyote time: walk off the right edge of the floor (x = 640) ---
	var left_at: int = await _walk_off(player)
	var coyote_ok: bool = left_at >= 0 and player.coyote_timer > 0.0 and not player.on_floor
	player.step(1.0 / 60.0, 1.0, true, true)
	await physics_frame
	check("coyote jump allowed just after leaving the ledge", coyote_ok and player.velocity.y < 0.0, "left_at=%d coyote=%f vy=%f" % [left_at, player.coyote_timer, player.velocity.y])

	# --- Coyote expires: same walk-off, wait 0.2 s (window is 0.10 s) ---
	player.respawn()
	left_at = await _walk_off(player)
	for i in 12:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	var expired: bool = left_at >= 0 and player.coyote_timer <= 0.0 and not player.on_floor
	player.step(1.0 / 60.0, 0.0, true, true)
	await physics_frame
	check("coyote jump denied after the window", expired and player.velocity.y >= 0.0, "left_at=%d coyote=%f vy=%f" % [left_at, player.coyote_timer, player.velocity.y])

	# --- Jump buffer fires on landing ---
	player.respawn()
	player.global_position = Vector2(200, 200)
	player.velocity = Vector2.ZERO
	# Fall, press jump just before landing.
	for i in 30:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
		if player.global_position.y > 280:
			break
	# Press jump while still airborne (buffered).
	player.step(1.0 / 60.0, 0.0, true, true)
	await physics_frame
	var buffered: bool = player.buffer_timer > 0.0
	# Continue until landing; buffer should fire.
	var fired: bool = false
	for i in 30:
		player.step(1.0 / 60.0, 0.0, false, true)
		await physics_frame
		if player.velocity.y < 0.0:
			fired = true
			break
	check("buffered jump fires on landing", buffered and fired, "buffered=%s fired=%s" % [buffered, fired])

	# --- Wall slide caps fall speed ---
	player.respawn()
	player.global_position = Vector2(540, 220)
	player.velocity = Vector2.ZERO
	for i in 20:
		player.step(1.0 / 60.0, 1.0, false, false)
		await physics_frame
	var slide_vy: float = player.velocity.y
	check("wall slide caps fall speed", slide_vy <= player.WALL_SLIDE_MAX_FALL + 1.0 and slide_vy > 0.0, "vy=%f cap=%f" % [slide_vy, player.WALL_SLIDE_MAX_FALL])

	# --- Wall jump pushes away ---
	player.respawn()
	player.global_position = Vector2(540, 220)
	player.velocity = Vector2.ZERO
	for i in 20:
		player.step(1.0 / 60.0, 1.0, false, false)
		await physics_frame
	player.step(1.0 / 60.0, 1.0, true, true)
	await physics_frame
	check("wall jump pushes away from wall", player.velocity.x < -50.0 and player.velocity.y < 0.0, "vx=%f vy=%f" % [player.velocity.x, player.velocity.y])

	# --- Pitfall: accelerations are per second, not per tick ---
	# 0.05 s of run input as 3 ticks at 60 Hz or 1 tick at 20 Hz gives the same speed (1800 px/s^2 * 0.05 s = 90).
	var p_a: CharacterBody2D = _make_player(world, Vector2(120, 300))
	var p_b: CharacterBody2D = _make_player(world, Vector2(300, 300))
	for i in 10:
		p_a.step(1.0 / 60.0, 0.0, false, false)
		p_b.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	for i in 3:
		p_a.step(1.0 / 60.0, 1.0, false, false)
	p_b.step(1.0 / 20.0, 1.0, false, false)
	check("dt-scaled acceleration (3 x 1/60 s == 1 x 1/20 s)", absf(p_a.velocity.x - p_b.velocity.x) < 0.5 and absf(p_a.velocity.x - 90.0) < 0.5, "60Hz=%f 30Hz=%f" % [p_a.velocity.x, p_b.velocity.x])
	p_a.queue_free()
	p_b.queue_free()

	# --- Pitfall: no double jump from single press ---
	player.respawn()
	player.global_position = Vector2(200, 300)
	for i in 10:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	player.step(1.0 / 60.0, 0.0, true, true)
	await physics_frame
	var vy_after_first: float = player.velocity.y
	# Same press held: no new jump.
	for i in 5:
		player.step(1.0 / 60.0, 0.0, false, true)
		await physics_frame
	check("single press = single jump (no double)", player.velocity.y > vy_after_first, "vy0=%f vy=%f" % [vy_after_first, player.velocity.y])

	# --- Pitfall: jump cut only while rising ---
	player.respawn()
	player.global_position = Vector2(200, 300)
	for i in 10:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	player.step(1.0 / 60.0, 0.0, true, true)
	await physics_frame
	# Let it fall past apex.
	for i in 40:
		player.step(1.0 / 60.0, 0.0, false, true)
		await physics_frame
		if player.velocity.y > 0.0:
			break
	var vy_before: float = player.velocity.y
	player.notify_jump_release()
	player.step(1.0 / 60.0, 0.0, false, false)
	await physics_frame
	check("jump cut ignored while falling", player.velocity.y >= vy_before, "before=%f after=%f" % [vy_before, player.velocity.y])

	# --- Hazard respawn ---
	player.respawn()
	player.global_position = Vector2(200, 300)
	for i in 5:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	var spawn: Vector2 = player.spawn_point
	var hz: Area2D = Hazard.new()
	hz.position = Vector2(200, 300)
	var hcs := CollisionShape2D.new()
	var hsh := RectangleShape2D.new()
	hsh.size = Vector2(40, 40)
	hcs.shape = hsh
	hz.add_child(hcs)
	world.add_child(hz)
	await physics_frame
	await physics_frame
	check("hazard respawns player to spawn", player.global_position.distance_to(spawn) < 2.0, "pos=%s spawn=%s" % [player.global_position, spawn])

	# --- Wall jump does not consume air jump (MAX_AIR_JUMPS=0) ---
	player.respawn()
	player.global_position = Vector2(540, 220)
	player.velocity = Vector2.ZERO
	for i in 20:
		player.step(1.0 / 60.0, 1.0, false, false)
		await physics_frame
	var air_before: int = player.air_jumps_left
	player.step(1.0 / 60.0, 1.0, true, true)
	await physics_frame
	check("wall jump does not spend air jump", player.air_jumps_left == air_before, "before=%d after=%d" % [air_before, player.air_jumps_left])

	# --- Apex hang reduces gravity ---
	player.respawn()
	player.global_position = Vector2(200, 300)
	for i in 10:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	player.step(1.0 / 60.0, 0.0, true, true)
	await physics_frame
	# Step until near apex.
	for i in 40:
		player.step(1.0 / 60.0, 0.0, false, true)
		await physics_frame
		if absf(player.velocity.y) < player.APEX_THRESHOLD:
			break
	var near_apex: bool = absf(player.velocity.y) < player.APEX_THRESHOLD
	check("apex hang active near top", near_apex, "vy=%f" % player.velocity.y)

	# --- Wall slide only when pushing toward wall ---
	player.respawn()
	player.global_position = Vector2(540, 220)
	player.velocity = Vector2.ZERO
	for i in 20:
		player.step(1.0 / 60.0, -1.0, false, false)
		await physics_frame
	# Not pushing toward wall: should fall faster than slide cap.
	var vy_away: float = player.velocity.y
	check("no wall slide when pushing away", vy_away > player.WALL_SLIDE_MAX_FALL, "vy=%f cap=%f" % [vy_away, player.WALL_SLIDE_MAX_FALL])

	# --- Terminal velocity clamp ---
	player.respawn()
	player.global_position = Vector2(200, -2000)
	player.velocity = Vector2.ZERO
	for i in 120:
		player.step(1.0 / 60.0, 0.0, false, false)
		await physics_frame
	check("terminal velocity clamped", player.velocity.y <= player.MAX_FALL_SPEED + 0.5, "vy=%f max=%f" % [player.velocity.y, player.MAX_FALL_SPEED])

	print("--- %d passed, %d failed ---" % [passed, failed])
	quit(1 if failed > 0 else 0)
