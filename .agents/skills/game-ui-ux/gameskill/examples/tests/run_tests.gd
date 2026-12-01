# Headless layout checks for the game-ui-ux example.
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

func frames(n := 2) -> void:
	for i in n:
		await process_frame

func _initialize() -> void:
	root.content_scale_size = Vector2i(1920, 1080)
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
	root.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_EXPAND
	var hud: Control = load("res://main.tscn").instantiate()
	root.add_child(hud)
	var player := Player.new()
	root.add_child(player)
	await frames()
	hud.bind(player)

	# Pattern 2: reference resolution with "expand".
	root.size = Vector2i(1280, 720)
	await frames()
	check("16:9 window shows the 1920x1080 reference", root.get_visible_rect().size.is_equal_approx(Vector2(1920, 1080)), str(root.get_visible_rect().size))
	root.size = Vector2i(2560, 1080)
	await frames()
	var wide := root.get_visible_rect().size
	check("ultrawide window expands the width, height stays 1080", is_equal_approx(wide.y, 1080.0) and wide.x > 2500.0, str(wide))

	# Pattern 1: anchors and containers follow the edges.
	var hearts: HBoxContainer = hud.hearts
	check("hearts hug the right edge on ultrawide", absf(hearts.get_global_rect().end.x - wide.x) < 1.0, str(hearts.get_global_rect()))
	check("score stays in the top-left corner", hud.score.get_global_rect().position == Vector2.ZERO)
	root.size = Vector2i(1280, 720)
	await frames()
	check("hearts follow the right edge back at 16:9", absf(hearts.get_global_rect().end.x - 1920.0) < 1.0, str(hearts.get_global_rect()))
	var xs: Array = []
	for h in hearts.get_children():
		xs.append((h as Control).position.x)
	check("container spaces 5 hearts 40 px apart (32 + separation 8)", xs.size() == 5 and is_equal_approx(xs[1] - xs[0], 40.0) and is_equal_approx(xs[4] - xs[3], 40.0), str(xs))
	check("menu stays centred", hud.get_node("Menu").get_global_rect().get_center().is_equal_approx(Vector2(960, 540)))

	# Pattern 3: safe area maths for a notched phone (1170x2532, 47 px notch,
	# 34 px home bar), UI at 1080x2337.
	var m := SafeArea.margins(Rect2(0, 47, 1170, 2451), Rect2(0, 0, 1170, 2532), Vector2(1080, 2337))
	check("notch becomes a top margin in UI units", m.top == 43 and m.bottom == 31 and m.left == 0 and m.right == 0, str(m))
	var desk := SafeArea.margins(Rect2(0, 0, 1920, 1080), Rect2(100, 100, 960, 540), Vector2(1920, 1080))
	check("on desktop the margins are 0", desk.values().all(func(v): return v == 0), str(desk))

	# Pattern 4: focus on open, and ui_down moves to Settings.
	var menu: Node = hud.get_node("Menu")
	menu.on_screen_shown()
	await frames()
	check("a control has focus when the menu opens", root.gui_get_focus_owner() == menu.play)
	var ev := InputEventAction.new()
	ev.action = "ui_down"
	ev.pressed = true
	root.push_input(ev)
	await frames()
	check("ui_down moves focus to Settings (gamepad/keyboard works)", root.gui_get_focus_owner() == menu.settings, str(root.gui_get_focus_owner()))
	menu.push("main")
	menu.push("settings")
	check("screen stack pops back to the previous screen", menu.pop() == "settings" and menu.pop() == "main" and menu.pop() == "")

	# Pattern 5: event-driven HUD.
	var before: int = hud.updates
	await frames(10)
	check("HUD does no work while nothing changes", hud.updates == before and not hud.has_method("_process"))
	player.damage(2)
	check("health signal updates the bar and hearts", is_equal_approx(hud.bar.value, 0.6) and hud.updates == before + 1 and is_equal_approx((hearts.get_child(3) as ColorRect).modulate.a, 0.2))

	# Font size floor from the pitfalls (18 px at 1080p on PC).
	check("default font size meets the 18 px PC floor at 1080p", int(ProjectSettings.get_setting("gui/theme/default_font_size")) >= 18)

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
