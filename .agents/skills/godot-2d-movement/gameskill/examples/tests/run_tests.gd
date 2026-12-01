# Headless checks for the godot-2d-movement example.
# godot --headless --path . --fixed-fps 60 -s tests/run_tests.gd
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

func frames(n: int) -> void:
	for i in n:
		await physics_frame

# Presses an action and returns the lowest velocity.y over the next frames
# (Input "just pressed" is picked up on the following physics tick).
func tap(action: String, body: CharacterBody2D) -> float:
	Input.action_press(action)
	var lowest := body.velocity.y
	for i in 3:
		await physics_frame
		lowest = minf(lowest, body.velocity.y)
	Input.action_release(action)
	return lowest

func _initialize() -> void:
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	await frames(2)
	var p: CharacterBody2D = main.platformer
	var t: CharacterBody2D = main.topdown

	await frames(60)
	check("platformer lands on the floor", p.is_on_floor(), "y=%s" % p.position.y)
	check("lands at floor height", absf(p.position.y - 284.0) < 1.5, "y=%s" % p.position.y)

	var x0 := p.position.x
	Input.action_press("move_right")
	await frames(30)
	Input.action_release("move_right")
	var moved := p.position.x - x0
	check("runs right at speed (no delta crawl)", moved > 90.0 and moved < 110.0, "moved %s px in 0.5 s" % moved)

	await frames(10)
	check("decelerates to a stop", is_zero_approx(p.velocity.x), "vx=%s" % p.velocity.x)

	var y0 := p.position.y
	var vy := await tap("jump", p)
	check("jump sets upward velocity", vy < -300.0, "vy=%s" % vy)
	await frames(15)
	check("jump rises", p.position.y < y0 - 40.0, "dy=%s" % (y0 - p.position.y))
	await frames(60)
	check("lands again after the jump", p.is_on_floor())

	# Walk off the ledge (gap starts at x=300), then jump within coyote time.
	p.position = Vector2(290, 284)
	await frames(2)
	Input.action_press("move_right")
	var left_floor := false
	for i in 30:
		await frames(1)
		if not p.is_on_floor():
			left_floor = true
			break
	Input.action_release("move_right")
	check("walks off the ledge", left_floor)
	var cvy := await tap("jump", p)
	check("coyote jump works just after leaving the ledge", cvy < -300.0, "vy=%s" % cvy)

	# Past coyote time a jump in the air must not fire.
	await frames(20)
	var late := await tap("jump", p)
	check("no jump in mid-air after coyote time", late > -300.0, "vy=%s" % late)

	Input.action_press("move_right")
	Input.action_press("move_down")
	await frames(2)
	check("top-down uses floating motion", t.motion_mode == CharacterBody2D.MOTION_MODE_FLOATING)
	check("top-down diagonal speed is normalized", absf(t.velocity.length() - 220.0) < 1.0, "speed=%s" % t.velocity.length())
	Input.action_release("move_right")
	Input.action_release("move_down")
	await frames(2)
	check("top-down stops without input", t.velocity.is_zero_approx())

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
