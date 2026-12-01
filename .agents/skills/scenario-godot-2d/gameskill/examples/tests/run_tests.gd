## Measure the AgentKit 2D scripts against the numbers in SKILL.md.
## Run from out/project:  godot --headless --fixed-fps 60 --path out/project -s run_tests.gd
extends SceneTree

const KIT := "res://addons/agentkit/2d/"
var passed := 0
var total := 0
var world: Node2D


func check(label: String, ok: bool, detail: Variant = "") -> void:
	total += 1
	if ok:
		passed += 1
	print(("PASS " if ok else "FAIL ") + label + ("" if str(detail) == "" else ": " + str(detail)))


func ticks(n: int) -> void:
	for i in n:
		await physics_frame


func box(pos: Vector2, size: Vector2) -> StaticBody2D:
	var b := StaticBody2D.new()
	var s := CollisionShape2D.new()
	var r := RectangleShape2D.new()
	r.size = size
	s.shape = r
	b.add_child(s)
	b.position = pos
	world.add_child(b)
	return b


func make_platformer(pos: Vector2, compensate := true) -> CharacterBody2D:
	var body: CharacterBody2D = load(KIT + "platformer_body.gd").new()
	body.use_input = false
	var t: Resource = load(KIT + "platformer_tuning.gd").new()
	t.compensate_integration = compensate
	body.tuning = t
	var s := CollisionShape2D.new()
	var r := RectangleShape2D.new()
	r.size = Vector2(12, 14)
	s.shape = r
	body.add_child(s)
	body.position = pos
	world.add_child(body)
	return body


func settle(body: CharacterBody2D) -> void:
	for i in 120:
		await physics_frame
		if body.is_on_floor() and absf(body.velocity.y) < 0.01:
			await ticks(2)
			return


## Full-hold jump from rest; returns apex height in px.
func jump_height(compensate: bool, hold_ticks := 999) -> float:
	var body := make_platformer(Vector2(0, -20), compensate)
	await settle(body)
	var y0 := body.position.y
	var top := y0
	body.jump_held = true
	body.jump_pressed = true
	await body.stepped
	body.jump_pressed = false
	for i in 80:
		if i >= hold_ticks:
			body.jump_held = false
		await body.stepped
		top = minf(top, body.position.y)
	body.queue_free()
	await ticks(1)
	return y0 - top


## Walk off a ledge; press jump on the k-th physics step that starts in the air. True when it jumps.
func coyote_trial(k: int) -> bool:
	var body := make_platformer(Vector2(-60, -20))
	await settle(body)
	body.intent_x = 1.0
	var air := 0
	var jumped := [false]
	body.jumped.connect(func() -> void: jumped[0] = true)
	for i in 200:
		await body.stepped
		if not body.is_on_floor():
			air += 1
			if air == k:
				body.jump_pressed = true
				await body.stepped
				body.jump_pressed = false
				break
	body.queue_free()
	await ticks(1)
	return jumped[0]


## Drop onto the floor; press jump k ticks before the landing tick. True when it jumps on landing.
func buffer_trial(k: int, land_tick: int) -> bool:
	var body := make_platformer(Vector2(500, -80))
	var jumped := [false]
	body.jumped.connect(func() -> void: jumped[0] = true)
	for i in land_tick + 12:
		body.jump_pressed = (i == land_tick - k)
		body.jump_held = true
		await body.stepped
	body.queue_free()
	await ticks(1)
	return jumped[0]


func landing_tick() -> int:
	var body := make_platformer(Vector2(500, -80))
	for i in 200:
		await body.stepped
		if body.is_on_floor():
			body.queue_free()
			await ticks(1)
			return i
	return -1


func _initialize() -> void:
	world = Node2D.new()
	root.add_child(world)
	box(Vector2(-500, 10), Vector2(1000, 20))   # floor top at y=0, ledge at x=0
	box(Vector2(700, 10), Vector2(800, 20))     # second floor for drop tests
	await ticks(2)

	# Jump height (stance 1)
	var h_comp: float = await jump_height(true)
	var h_raw: float = await jump_height(false)
	check("compensated jump lands on the 56 px design (SKILL: 56.25 px)", absf(h_comp - 56.25) < 0.3, "%.2f px" % h_comp)
	check("without compensation the apex is short (SKILL: 53.5 px)", absf(h_raw - 53.5) < 0.6, "%.2f px" % h_raw)
	var h_cut: float = await jump_height(true, 6)
	check("releasing jump early cuts the height (variable jump)", h_cut < 0.7 * h_comp, "%.2f px" % h_cut)

	# Coyote time in whole ticks (stance 2)
	var tuning: Resource = load(KIT + "platformer_tuning.gd").new()
	check("0.1 s coyote window is 6 ticks at 60 Hz", tuning.ticks(0.1) == 6, tuning.ticks(0.1))
	var last_ok := 0
	for k in range(1, 10):
		if await coyote_trial(k):
			last_ok = k
	check("a jump still works on airborne ticks 1..6 after the ledge, not later", last_ok == 6, "last airborne tick that jumped: %d" % last_ok)

	# Jump buffer: press m steps before the first grounded step (the step that can jump)
	var land := await landing_tick()
	var results := []
	for k in range(0, 9):
		results.append(await buffer_trial(k, land))
	var window := 0
	while window < results.size() and results[window]:
		window += 1
	var monotonic := not results.slice(window).has(true)
	check("a jump pressed shortly before landing is buffered, and early presses are not", monotonic and window >= 4 and window <= 6, "works for presses 1..%d steps before the jump step" % window)
	print("INFO buffer_time 0.1 s = %d ticks, but the press tick already counts down, so the grace is %d steps (coyote gets the full 6)" % [tuning.ticks(0.1), window])

	# Corner correction: a ceiling overlapping the head by 3 px
	var ceil := box(Vector2(-206 + 3 - 50, -40), Vector2(100, 10))  # right edge 3 px into the head
	var body := make_platformer(Vector2(-200, -20))
	await settle(body)
	var x0 := body.position.x
	body.jump_held = true
	body.jump_pressed = true
	await body.stepped
	body.jump_pressed = false
	var top := body.position.y
	for i in 40:
		await body.stepped
		top = minf(top, body.position.y)
	check("head clipping a ceiling corner by 3 px is nudged sideways", body.corrections > 0 and body.position.x > x0, "corrections %d, dx %.1f" % [body.corrections, body.position.x - x0])
	check("after the nudge the jump keeps rising past the ceiling", top < -45.0, "apex y %.1f" % top)
	body.queue_free()
	ceil.queue_free()
	await ticks(1)

	# Top-down: move_toward caps speed and stops without a sign flip (stance 3)
	for model in ["linear", "steer"]:
		var td: CharacterBody2D = load(KIT + "topdown_body.gd").new()
		td.use_input = false
		td.model = model
		td.motion_mode = CharacterBody2D.MOTION_MODE_FLOATING
		var s := CollisionShape2D.new()
		s.shape = CircleShape2D.new()
		td.add_child(s)
		td.position = Vector2(0, -400)
		world.add_child(td)
		td.intent = Vector2(1, 1)
		var vmax := 0.0
		for i in 60:
			await td.stepped
			vmax = maxf(vmax, td.velocity.length())
		td.intent = Vector2.ZERO
		var flips := 0
		var prev := td.velocity.x
		for i in 90:
			await td.stepped
			if signf(td.velocity.x) != signf(prev) and td.velocity.x != 0.0:
				flips += 1
			prev = td.velocity.x
		check("%s: diagonal speed is capped at 120 px/s" % model, absf(vmax - 120.0) < 0.5, "%.2f" % vmax)
		check("%s: stops at exactly zero with no sign flip" % model, td.velocity == Vector2.ZERO and flips == 0, "%s, %d flips" % [td.velocity, flips])
		td.queue_free()

	# Camera lead (stance 4): 32 px lookahead, damping 8, 120 px/s -> about 32 - 120/8 = 17 px
	var walker := make_platformer(Vector2(-480, -20))
	await settle(walker)
	var cam: Camera2D = load(KIT + "follow_camera_2d.gd").new()
	world.add_child(cam)
	cam.target = walker
	cam.snap_to_target()
	walker.intent_x = 1.0
	for i in 180:
		await walker.stepped
	var lead: float = cam.focus.x - walker.position.x
	check("camera leads by lookahead minus speed/damping (SKILL: 16 px at 120 px/s)", lead > 14.0 and lead < 18.5, "%.2f px" % lead)
	walker.queue_free()
	cam.queue_free()

	# Physics layers (stance 9)
	var nb := CharacterBody2D.new()
	check("a new body starts on layer 1 and mask 1", nb.collision_layer == 1 and nb.collision_mask == 1)
	nb.set_collision_layer_value(3, true)
	var bits := 0
	for i in 32:
		bits += (nb.collision_layer >> i) & 1
	check("adding layer 3 without clearing 1 leaves 2 bits set", bits == 2, nb.collision_layer)
	nb.free()

	# Tiles (stance 7): 47-tile blob TileSet built in code, painted with one terrain call, audited
	var TB = load(KIT + "tileset_builder.gd")
	var TT = load(KIT + "terrain_tools.gd")
	var info := {}
	var ts: TileSet = TB.build_tileset({"texture": "res://tiles/blob47.png", "tile_size": Vector2i(16, 16), "terrain_mode": "corners_and_sides", "bits": "alpha", "collision": "full"}, info)
	check("tileset_builder makes a 47-tile terrain TileSet from the atlas art", ts != null and int(info.get("tiles", 0)) == 47, info.get("tiles"))
	var layer := TileMapLayer.new()
	layer.tile_set = ts
	world.add_child(layer)
	var rows := ["..........", ".######...", ".#....##..", ".#.##..#..", ".######...", ".........."]
	layer.set_cells_terrain_connect(TT.cells_from_ascii(rows, "#"), 0, 0)
	var audit: Dictionary = TT.audit_layer(layer)
	check("terrain solver picks the right tile for every cell (0 mismatches)", int(audit.get("side_mismatches", -1)) == 0 and int(audit.get("corner_mismatches", -1)) == 0, audit.get("cells", ""))
	layer.queue_free()

	# Dual grid: a single world cell lights the 4 display cells around it with indices 8, 4, 2, 1
	var dts := TileSet.new()
	dts.tile_size = Vector2i(16, 16)
	var src := TileSetAtlasSource.new()
	src.texture = load("res://tiles/dual.png")
	src.texture_region_size = Vector2i(16, 16)
	for y in 4:
		for x in 4:
			src.create_tile(Vector2i(x, y))
	dts.add_source(src, 0)
	var dual: Node2D = load(KIT + "dual_grid.gd").new()
	var wl := TileMapLayer.new()
	wl.tile_set = dts
	var dl := TileMapLayer.new()
	dl.tile_set = dts
	dual.add_child(wl)
	dual.add_child(dl)
	dual.world = wl
	dual.display = dl
	world.add_child(dual)
	dual.set_world_cell(Vector2i(2, 2), true)
	var idx := [dual.display_index(Vector2i(2, 2)), dual.display_index(Vector2i(3, 2)), dual.display_index(Vector2i(2, 3)), dual.display_index(Vector2i(3, 3))]
	check("dual grid: one world cell gives display indices BR=8, BL=4, TR=2, TL=1", idx == [8, 4, 2, 1], idx)
	check("dual grid: display layer is offset by minus half a tile", dl.position == wl.position - Vector2(8, 8), dl.position)

	# Scene audit rules
	var A = load(KIT + "audit_2d.gd")
	var scene := Node2D.new()
	var c := Camera2D.new()
	c.position_smoothing_enabled = true
	scene.add_child(c)
	var l := PointLight2D.new()
	l.shadow_enabled = true
	scene.add_child(l)
	var area := CharacterBody2D.new()
	area.collision_mask = 0
	scene.add_child(area)
	var rules := []
	for i in A.audit_tree(scene):
		rules.append(i.rule)
	check("audit_2d flags idle camera smoothing, a light with no texture, shadows with no occluder, mask 0", rules.has("camera_idle_smoothing") and rules.has("light_no_texture") and rules.has("shadow_no_occluder") and rules.has("mask_zero"), rules)
	scene.free()

	print("RESULT %d/%d" % [passed, total])
	quit(0 if passed == total else 1)
