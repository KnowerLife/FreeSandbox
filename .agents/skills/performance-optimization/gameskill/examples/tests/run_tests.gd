# Checks for the performance-optimization example. Draw calls need a real
# renderer: xvfb-run -a godot --path . --rendering-driver opengl3 -s tests/run_tests.gd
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
		await process_frame

func draw_calls() -> int:
	await frames(3)
	await RenderingServer.frame_post_draw
	return int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))

func tex(c: Color) -> ImageTexture:
	var img := Image.create(8, 8, false, Image.FORMAT_RGBA8)
	img.fill(c)
	return ImageTexture.create_from_image(img)

func _initialize() -> void:
	# Pattern 1.
	check("60 / 30 / 120 FPS budgets are 16.67 / 33.3 / 8.33 ms",
		absf(Budget.frame_ms(60) - 16.67) < 0.01 and absf(Budget.frame_ms(30) - 33.33) < 0.01 and absf(Budget.frame_ms(120) - 8.33) < 0.01)
	check("sub-budgets at 60 FPS leave slack inside 16.67 ms", Budget.SLICES_60.values().reduce(func(a, b): return a + b) < Budget.frame_ms(60))
	check("a subsystem over its slice is flagged", Budget.over_budget({"scripts": 7.5, "physics": 2.0}) == ["scripts"])

	# Pattern 2: TIME_PROCESS is in seconds.
	var busy: Node = load("res://busy.gd").new()
	root.add_child(busy)
	busy.burn_ms = 6.0
	# Monitors refresh about once a second, so wait 1.5 s of frames.
	var w0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - w0 < 1500:
		await process_frame
	var tp := Performance.get_monitor(Performance.TIME_PROCESS)
	print("INFO TIME_PROCESS with a 6 ms burn: %f" % tp)
	check("TIME_PROCESS is in seconds: with a 6 ms burn it reads 0.005-0.02, not 6", tp > 0.005 and tp < 0.02, str(tp))
	busy.burn_ms = 0.0
	busy.queue_free()

	# Pattern 3: pooling.
	var pool: Node = load("res://pool.gd").new()
	root.add_child(pool)
	pool.prewarm(64)
	var nodes_before := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	var t0 := Time.get_ticks_usec()
	for frame in 100:
		var live: Array[Node2D] = []
		for i in 50:
			live.append(pool.acquire())
		for n in live:
			pool.release(n)
	var pooled_us := Time.get_ticks_usec() - t0
	check("5000 acquires reuse the 64 pre-warmed bullets (no new instances)", pool.created == 64, str(pool.created))
	check("node count is unchanged after 100 frames of shooting", Performance.get_monitor(Performance.OBJECT_NODE_COUNT) == nodes_before)
	var scene: PackedScene = load("res://bullet.tscn")
	t0 = Time.get_ticks_usec()
	for frame in 100:
		var live: Array[Node] = []
		for i in 50:
			var b := scene.instantiate()
			root.add_child(b)
			live.append(b)
		for n in live:
			n.free()
	var churn_us := Time.get_ticks_usec() - t0
	print("INFO 5000 pooled acquire/release %d us, instantiate/free %d us" % [pooled_us, churn_us])
	check("pooling is faster than instantiate/free per shot", pooled_us < churn_us, "%d vs %d us" % [pooled_us, churn_us])
	pool.queue_free()

	# Pattern 4: draw calls.
	var layer := Node2D.new()
	root.add_child(layer)
	var base := await draw_calls()
	var shared := tex(Color.WHITE)
	for i in 200:
		var s := Sprite2D.new()
		s.texture = shared
		s.position = Vector2(20 + (i % 20) * 30, 20 + (i / 20) * 30)
		layer.add_child(s)
	var same := await draw_calls() - base
	for c in layer.get_children():
		c.free()
	for i in 200:
		var s := Sprite2D.new()
		s.texture = tex(Color(randf(), randf(), randf()))
		var m := CanvasItemMaterial.new()       # a unique material per sprite breaks batching
		s.material = m
		s.position = Vector2(20 + (i % 20) * 30, 20 + (i / 20) * 30)
		layer.add_child(s)
	var unique := await draw_calls() - base
	for c in layer.get_children():
		c.free()
	print("INFO 200 sprites: shared texture %d draw calls, unique texture+material %d" % [same, unique])
	check("200 sprites sharing one texture batch into a few draw calls", same <= 5, str(same))
	check("unique textures and materials cost many more draw calls", unique >= 10 * maxi(same, 1), "%d vs %d" % [unique, same])
	var mm := MultiMesh.new()
	mm.mesh = QuadMesh.new()
	(mm.mesh as QuadMesh).size = Vector2(8, 8)
	mm.instance_count = 1000
	for i in 1000:
		mm.set_instance_transform_2d(i, Transform2D(0, Vector2(10 + (i % 40) * 15, 10 + (i / 40) * 14)))
	var mmi := MultiMeshInstance2D.new()
	mmi.multimesh = mm
	layer.add_child(mmi)
	var multi := await draw_calls() - base
	print("INFO 1000 MultiMesh instances: %d draw calls" % multi)
	check("1000 MultiMesh instances draw in one call", multi <= 2, str(multi))

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
