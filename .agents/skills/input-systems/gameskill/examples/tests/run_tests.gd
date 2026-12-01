# Headless checks for the input-systems example.
# godot --headless --path . --fixed-fps 60 -s tests/run_tests.gd
extends SceneTree

const TEST_SAVE := "user://bindings_test.cfg"
var passed := 0
var failed := 0

func check(name: String, ok: bool, detail := "") -> void:
	if ok:
		passed += 1
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func key(code: int) -> InputEventKey:
	var k := InputEventKey.new()
	k.physical_keycode = code
	k.pressed = true
	return k

func frames(n: int) -> void:
	for i in n:
		await physics_frame

func _initialize() -> void:
	Bindings.reset_defaults()
	# Deadzone
	check("deadzone zeroes small stick noise", Bindings.apply_deadzone(Vector2(0.1, 0.1)) == Vector2.ZERO)
	var edge := Bindings.apply_deadzone(Vector2(0.21, 0))
	check("output ramps from 0 at the deadzone edge", edge.x > 0.0 and edge.x < 0.05, str(edge))
	var diag := Bindings.apply_deadzone(Vector2(0.9, 0.9))
	check("radial deadzone caps diagonal length at 1", is_equal_approx(diag.length(), 1.0), str(diag.length()))
	check("diagonal keeps its direction", is_equal_approx(diag.x, diag.y))
	check("curve > 1 gives finer control near centre", Bindings.apply_deadzone(Vector2(0.6, 0), 0.2, 2.0).x < Bindings.apply_deadzone(Vector2(0.6, 0)).x)

	# Bindable filter
	var echo := key(KEY_X)
	echo.echo = true
	check("key repeat is not bindable", not Bindings.is_bindable(echo))
	var noise := InputEventJoypadMotion.new()
	noise.axis_value = 0.3
	check("stick noise is not bindable", not Bindings.is_bindable(noise))

	# Rebinding
	check("conflict: D is already move_right", not Bindings.rebind(&"jump", key(KEY_D)))
	check("conflict leaves jump unchanged", InputMap.action_has_event(&"jump", key(KEY_SPACE)))
	check("rebind jump to J succeeds", Bindings.rebind(&"jump", key(KEY_J)))
	check("old key binding was replaced", not InputMap.action_has_event(&"jump", key(KEY_SPACE)))
	check("pad binding of the same action is kept", InputMap.action_get_events(&"jump").any(func(e): return e is InputEventJoypadButton))
	var stored: InputEventKey = InputMap.action_get_events(&"jump").filter(func(e): return e is InputEventKey)[0]
	check("stores the physical key, keycode left 0", stored.physical_keycode == KEY_J and stored.keycode == 0)
	var pad := InputEventJoypadButton.new()
	pad.device = 2
	pad.button_index = JOY_BUTTON_X
	pad.pressed = true
	Bindings.rebind(&"dash", pad)
	var dash_pad = InputMap.action_get_events(&"dash").filter(func(e): return e is InputEventJoypadButton)[0]
	check("pad binding is for all devices (-1)", dash_pad.device == -1)

	# Persistence
	Bindings.save_bindings(TEST_SAVE)
	InputMap.load_from_project_settings()
	check("defaults restored before load", InputMap.action_has_event(&"jump", key(KEY_SPACE)))
	check("load_bindings reads the saved file", Bindings.load_bindings(TEST_SAVE))
	check("saved rebinding survives a restart", InputMap.action_has_event(&"jump", key(KEY_J)))
	Bindings.reset_defaults(TEST_SAVE)
	Bindings.reset_defaults()
	check("reset to defaults", InputMap.action_has_event(&"jump", key(KEY_SPACE)) and not FileAccess.file_exists(TEST_SAVE))

	# Buffer + coyote with the player
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	await frames(2)
	var p: CharacterBody2D = main.player
	await frames(90)
	check("player lands", p.is_on_floor())
	p.velocity.y = -300.0
	await frames(2)
	# Press jump while still airborne, shortly before landing.
	var pressed_early := false
	for i in 120:
		await frames(1)
		if not pressed_early and p.velocity.y > 0.0 and p.position.y > 270.0:
			Input.action_press("jump")
			await frames(1)
			Input.action_release("jump")
			pressed_early = true
		if pressed_early and p.jumps > 0:
			break
	check("buffered early press jumps on touchdown", pressed_early and p.jumps == 1, "jumps=%d" % p.jumps)

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
