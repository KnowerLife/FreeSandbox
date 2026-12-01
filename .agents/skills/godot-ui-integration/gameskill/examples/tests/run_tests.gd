## Godot checks for the skill's invariants and completion gate.
## xvfb-run -a -s "-screen 0 2000x1200x24" godot --path . --rendering-driver opengl3 --audio-driver Dummy -s tests/run_tests.gd
extends SceneTree

var passed := 0
var total := 0


func check(label: String, ok: bool, detail: Variant = "") -> void:
	total += 1
	if ok:
		passed += 1
	print(("PASS " if ok else "FAIL ") + label + ("" if str(detail) == "" else ": " + str(detail)))


func frames(n: int) -> void:
	for i in n:
		await process_frame


func count_nodes(n: Node) -> int:
	var c := 1
	for ch in n.get_children():
		c += count_nodes(ch)
	return c


func press(action: String) -> void:
	var ev := InputEventAction.new()
	ev.action = action
	ev.pressed = true
	Input.parse_input_event(ev)
	await frames(2)
	ev = InputEventAction.new()
	ev.action = action
	ev.pressed = false
	Input.parse_input_event(ev)
	await frames(2)


func _initialize() -> void:
	DisplayServer.window_set_size(Vector2i(1920, 1080))
	await frames(3)
	var shop_scene: PackedScene = load("res://scenes/shop.tscn")

	# 1. The composition is in the .tscn: visible before _ready() runs
	var cold: Control = shop_scene.instantiate()
	var panel: NinePatchRect = cold.get_node("ShopPanel")
	var card1: Control = cold.get_node("ShopPanel/Cards/Card1")
	check("shop.tscn opens with ShopPanel, title, coins and 3 cards before _ready", panel != null and cold.get_node("ShopPanel/Title").text == "Shop" and cold.get_node("ShopPanel/Cards").get_child_count() == 3)
	check("cards show representative state in the scene file (name, price, Buy)", card1.get_node("NameLabel").text == "Sword" and card1.get_node("PriceLabel").text == "120" and card1.get_node("BuyButton").text == "Buy")
	var before_nodes := count_nodes(cold)
	var before_rect := Rect2(panel.position, panel.size)
	cold.free()

	# 2. Runtime binding fills data without creating or moving layout
	var main: Control = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	root.add_child(main)
	await frames(3)
	var open_btn: Button = main.get_node("OpenShop")
	check("entry: the open button has focus on start", open_btn.has_focus())
	open_btn.pressed.emit()
	await frames(3)
	var shop: Control = main.shop
	check("entry: pressing Open shop adds the overlay", shop != null and shop.is_inside_tree())
	panel = shop.get_node("ShopPanel")
	check("binding adds no nodes (layout not built in code)", count_nodes(shop) == before_nodes, "%d vs %d" % [count_nodes(shop), before_nodes])
	check("binding does not move the panel", Rect2(panel.position, panel.size) == before_rect, Rect2(panel.position, panel.size))
	var c2: Control = shop.get_node("ShopPanel/Cards/Card2")
	var c3: Control = shop.get_node("ShopPanel/Cards/Card3")
	check("dynamic text comes from data, not baked art", c2.get_node("NameLabel").text == "Shield" and c2.get_node("PriceLabel").text == "90" and c3.get_node("NameLabel").text == "Crown")
	check("unaffordable item is disabled with its own label", c3.get_node("BuyButton").disabled and c3.get_node("BuyButton").text == "Too expensive")
	var b1: Button = shop.get_node("ShopPanel/Cards/Card1/BuyButton")
	check("focus lands on the first Buy button", b1.has_focus())

	# 3. Keyboard / controller navigation and the buy path
	await press("ui_right")
	var b2: Button = c2.get_node("BuyButton")
	check("ui_right moves focus to the next card", b2.has_focus(), get_root().gui_get_focus_owner())
	await press("ui_accept")
	check("ui_accept buys the Shield: 300 - 90 = 210 coins", shop.coins == 210 and shop.get_node("ShopPanel/CoinsLabel").text == "Coins: 210", shop.coins)
	b1.pressed.emit()
	await frames(2)
	check("buying the Sword leaves 90 and disables it (90 < 120)", shop.coins == 90 and b1.disabled, shop.coins)

	# 4. Decorative children do not intercept input
	var deco := ["Dim", "ShopPanel/Title", "ShopPanel/CoinsLabel", "ShopPanel/Cards/Card1/Icon", "ShopPanel/Cards/Card1/NameLabel"]
	var all_ignore := true
	for p in deco:
		all_ignore = all_ignore and (shop.get_node(p) as Control).mouse_filter == Control.MOUSE_FILTER_IGNORE
	check("decorative nodes use mouse_filter IGNORE", all_ignore)
	var hit := shop.get_node("ShopPanel/Cards/Card2/BuyButton") as Button
	var center := hit.get_global_rect().get_center()
	var mb := InputEventMouseButton.new()
	mb.button_index = MOUSE_BUTTON_LEFT
	mb.position = center
	mb.global_position = center
	mb.pressed = true
	var got := [false]
	hit.pressed.connect(func() -> void: got[0] = true)
	root.push_input(mb)
	mb = mb.duplicate()
	mb.pressed = false
	root.push_input(mb)
	await frames(2)
	check("a click in the middle of a Buy button reaches the button", got[0])

	# 5. Target resolution and exit path
	check("runs at the 1920x1080 target", root.get_visible_rect().size == Vector2(1920, 1080), root.get_visible_rect().size)
	await press("ui_cancel")
	await frames(2)
	check("exit: ui_cancel closes the overlay", main.shop == null)
	check("exit: focus returns to the Open shop button", open_btn.has_focus())
	print("RESULT %d/%d" % [passed, total])
	quit(0 if passed == total else 1)
