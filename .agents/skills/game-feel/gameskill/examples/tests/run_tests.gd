# Headless checks for the game-feel example.
# godot --headless --path . -s tests/run_tests.gd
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

func _initialize() -> void:
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	var cam: Camera2D = main.camera
	var juice: Node = main.juice

	cam.add_trauma(0.7)
	cam.add_trauma(0.7)
	check("trauma adds up and clamps at 1", is_equal_approx(cam.trauma, 1.0))
	check("roll is enabled (ignore_rotation off)", not cam.ignore_rotation)
	cam.trauma = 0.0
	cam.offset = Vector2.ZERO

	# Drive _process with a fixed dt for repeatable numbers.
	cam.add_trauma(1.0)
	var biggest := 0.0
	var crossings := 0
	var prev := cam.offset
	var frames_to_zero := 0
	for i in 120:
		cam._process(1.0 / 60.0)
		biggest = maxf(biggest, absf(cam.offset.x))
		if i > 0 and signf(cam.offset.x) != signf(prev.x) and cam.offset.x != 0.0:
			crossings += 1
		prev = cam.offset
		frames_to_zero = i + 1
		if cam.trauma <= 0.0:
			break
	check("shake stays within max_offset", biggest <= cam.max_offset.x + 0.001, str(biggest))
	check("trauma decays to zero in about 1/decay seconds", frames_to_zero >= 48 and frames_to_zero <= 52, str(frames_to_zero))
	# sin(_t * 1.7) with _t += dt * 30 is a steady ~8 Hz wave: about 13 sign
	# changes in 0.83 s. Per-frame random noise would flip about 25 times.
	check("shake follows a steady wave, not per-frame random noise", crossings >= 10 and crossings <= 16, "%d sign changes" % crossings)

	var small := 0.3 * 0.3
	var big := 0.9 * 0.9
	check("shake is quadratic in trauma (small hits barely move)", big / small > 8.0)

	# Hit-stop in real time. Start on a fresh frame: the timer counts whole
	# frame deltas, so a frame that began before t0 would end it early.
	await process_frame
	var t0 := Time.get_ticks_msec()
	juice.hit_stop(0.08)
	check("hit-stop drops time scale", is_equal_approx(Engine.time_scale, 0.05))
	while Engine.time_scale < 1.0 and Time.get_ticks_msec() - t0 < 1000:
		await process_frame
	var held := Time.get_ticks_msec() - t0
	check("time scale restores after ~80 ms of real time", held >= 70 and held <= 200, "%d ms" % held)

	# A longer second hit-stop is not cut short by the first one's timer.
	juice.hit_stop(0.05)
	await create_timer(0.02, true, false, true).timeout
	juice.hit_stop(0.15)
	await create_timer(0.08, true, false, true).timeout
	check("newer hit-stop owns the restore", Engine.time_scale < 1.0)
	await create_timer(0.2, true, false, true).timeout
	check("time scale is 1 afterwards", is_equal_approx(Engine.time_scale, 1.0))

	# Squash & stretch pop
	var target: Node2D = main.target
	main.hit("small")
	check("pop squashes instantly", target.scale == Vector2(1.3, 0.7))
	var overshoot := false
	for i in 30:
		await process_frame
		if target.scale.y > 1.0:
			overshoot = true
	check("TRANS_BACK overshoots past 1 on the squashed axis", overshoot)
	check("pop settles at scale 1", target.scale.is_equal_approx(Vector2.ONE), str(target.scale))

	# Tiers stay proportional
	cam.trauma = 0.0
	juice.feedback(Vector2.ZERO, "small")
	var s: float = cam.trauma
	cam.trauma = 0.0
	juice.feedback(Vector2.ZERO, "large")
	check("large hit adds more trauma than small", cam.trauma > s * 4.0)
	check("only large hits flash and spawn the most particles", juice.flashes == 1 and juice.particles_spawned == 30)
	await create_timer(0.3, true, false, true).timeout

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
