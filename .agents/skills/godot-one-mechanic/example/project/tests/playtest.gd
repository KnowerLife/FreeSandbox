extends SceneTree
## Headless playtests, one group per mechanic. Every mechanic keeps its own tests, and all earlier groups run
## again after each new mechanic, so adding one never silently breaks another.
## usage: godot --headless --path . -s res://tests/playtest.gd [-- --only=move_jump]

const LEVEL := preload("res://level.tscn")
var failed := 0
var lvl: Node2D
var p: CharacterBody2D


func check(ok: bool, name: String, detail: String = "") -> void:
	print(("PASS " if ok else "FAIL ") + name + (": " + detail if detail != "" else ""))
	if not ok:
		failed += 1


func fresh(spawn: Vector2 = Vector2(120, 380), glide: bool = true) -> void:
	for a in ["left", "right", "jump"]:
		Input.action_release(a)
	if lvl:
		lvl.queue_free()
		await process_frame
	lvl = LEVEL.instantiate()
	root.add_child(lvl)
	p = lvl.player
	p.position = spawn
	p.get_node("Glide").enabled = glide
	await frames(10)   # settle on the floor


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func until(cond: Callable, limit: int) -> int:
	for i in limit:
		if cond.call():
			return i
		await physics_frame
	return -1


func group_move_jump(tag: String, glide: bool) -> void:
	await fresh(Vector2(280, 380), glide)
	var x0 := p.position.x
	Input.action_press("left")
	await frames(60)
	Input.action_release("left")
	var dx := x0 - p.position.x
	check(absf(dx - 220.0) < 11.0, tag + "move_speed: one second of left moves about 220 px", "%.1f px" % dx)

	await fresh(Vector2(120, 380), glide)
	var y0 := p.position.y
	var top := y0
	Input.action_press("jump")
	for i in 50:
		await physics_frame
		top = minf(top, p.position.y)
	var apex := y0 - top
	check(apex > 73.0 and apex < 79.0, tag + "jump_apex: 73.5 px in theory, about 77 px at 60 Hz, even with jump held", "%.1f px" % apex)
	Input.action_release("jump")
	await frames(40)
	check(p.is_on_floor() and absf(p.position.y - y0) < 1.0, tag + "lands_on_start_cliff: back on the floor at the same height")

	await fresh(Vector2(200, 380), glide)
	Input.action_press("right")
	await until(func(): return p.position.x >= 262.0, 120)
	Input.action_press("jump")
	await frames(4)
	Input.action_release("jump")
	await frames(80)
	Input.action_release("right")
	await frames(20)
	check(p.position.x > 360.0 and p.is_on_floor() and absf(p.position.y - 380.0) < 1.0, tag + "clears_step: a running jump clears the 48 px step", "x %.0f y %.0f" % [p.position.x, p.position.y])

	await fresh(Vector2(560, 380), glide)
	Input.action_press("right")
	await until(func(): return not p.is_on_floor(), 60)
	await frames(3)
	Input.action_press("jump")
	await frames(2)
	var vy := p.velocity.y
	Input.action_release("jump")
	Input.action_release("right")
	check(vy < -300.0, tag + "coyote_jump: a jump 3 frames after leaving the ledge still counts", "vy %.0f" % vy)


func group_glide(tag: String) -> void:
	# without the glide the gap cannot be crossed: that is why the mechanic exists
	await fresh(Vector2(450, 380), false)
	Input.action_press("right")
	await until(func(): return p.position.x >= 585.0, 120)
	Input.action_press("jump")
	await frames(150)
	Input.action_release("jump")
	Input.action_release("right")
	check(p.position.y > 600.0, tag + "gap_needs_glide: the best plain jump falls into the 300 px gap", "x %.0f y %.0f" % [p.position.x, p.position.y])

	await fresh(Vector2(450, 380), true)
	Input.action_press("right")
	await until(func(): return p.position.x >= 585.0, 120)
	Input.action_press("jump")
	var fastest := 0.0
	var falling_started := false
	for i in 150:
		await physics_frame
		if p.velocity.y > 0.0:
			falling_started = true
		if falling_started and not p.is_on_floor():
			fastest = maxf(fastest, p.velocity.y)
		if p.is_on_floor() and falling_started:
			break
	Input.action_release("jump")
	Input.action_release("right")
	await frames(5)
	check(fastest <= 90.01 and fastest > 80.0, tag + "glide_caps_fall: fall speed held at 90 px/s while jump is held", "max %.1f" % fastest)
	check(p.is_on_floor() and p.position.x > 900.0 and absf(p.position.y - 420.0) < 1.0, tag + "glide_crosses_gap: holding jump carries the player onto the far cliff", "x %.0f y %.0f" % [p.position.x, p.position.y])

	await fresh(Vector2(120, 380), true)
	Input.action_press("jump")
	await until(func(): return p.velocity.y > 0.0, 60)
	await frames(30)
	var gliding := p.velocity.y
	Input.action_release("jump")
	await frames(8)
	check(gliding <= 90.01 and p.velocity.y > 150.0, tag + "release_drops: letting go of jump returns to normal gravity", "%.0f -> %.0f px/s" % [gliding, p.velocity.y])


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	var only := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--only="):
			only = a.substr(7)
	if only in ["", "move_jump"]:
		await group_move_jump("[1 move_jump] ", false)   # as it was before mechanic 2 existed
	if only in ["", "glide"]:
		await group_glide("[2 glide] ")
		# regression: mechanic 1's playtests again, now that mechanic 2 exists
		await group_move_jump("[1 after 2] ", true)
	print("DONE %d failed" % failed)
	quit(1 if failed else 0)
