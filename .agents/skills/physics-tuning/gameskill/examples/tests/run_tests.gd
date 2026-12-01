# Headless checks for the physics-tuning example.
# godot --headless --fixed-fps 60 --path . -s tests/run_tests.gd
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

func ticks(n: int) -> void:
	for i in n:
		await physics_frame

func body(at: Vector2, layer: int, mask: int, radius := 6.0) -> RigidBody2D:
	var b := RigidBody2D.new()
	b.position = at
	b.collision_layer = layer
	b.collision_mask = mask
	var c := CircleShape2D.new()
	c.radius = radius
	var cs := CollisionShape2D.new()
	cs.shape = c
	b.add_child(cs)
	return b

func _initialize() -> void:
	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	await ticks(2)

	# Pattern 2: tunneling and CCD.
	check("rule of thumb flags the bullet: 40 px per step vs a 4 px wall",
		PhysicsLib.needs_ccd(main.BULLET_SPEED, 60, main.WALL_THICKNESS))
	check("rule of thumb passes a slow body", not PhysicsLib.needs_ccd(120.0, 60, 4.0))
	main.fire()
	await ticks(30)
	var nx: float = main.bullet_no_ccd.position.x
	var cx: float = main.bullet_ccd.position.x
	check("without CCD the fast bullet tunnels through the thin wall", nx > main.WALL_X, "x=%s" % nx)
	check("with CCD_MODE_CAST_RAY the same bullet is stopped", cx < main.WALL_X, "x=%s" % cx)
	var capped := PhysicsLib.cap_velocity(Vector2(3000, 4000))
	check("speed cap keeps direction and clamps length",
		is_equal_approx(capped.length(), PhysicsLib.MAX_SPEED) and capped.normalized().is_equal_approx(Vector2(0.6, 0.8)))
	check("speed cap leaves slow velocity alone", PhysicsLib.cap_velocity(Vector2(10, 0)) == Vector2(10, 0))

	# Pattern 3: mass does not change fall speed; damping stops sooner.
	var light := body(Vector2(1000, 0), 0, 0)
	var heavy := body(Vector2(1100, 0), 0, 0)
	light.mass = 1.0
	heavy.mass = 10.0
	root.add_child(light)
	root.add_child(heavy)
	await ticks(30)
	check("a 10x heavier body falls at the same speed",
		absf(light.position.y - heavy.position.y) < 0.5 and light.position.y > 100.0,
		"light %s heavy %s" % [light.position.y, heavy.position.y])
	var scaled := body(Vector2(1200, 0), 0, 0)
	scaled.gravity_scale = 1.5
	root.add_child(scaled)
	var ref := body(Vector2(1300, 0), 0, 0)
	root.add_child(ref)
	await ticks(30)
	var ratio := scaled.linear_velocity.y / ref.linear_velocity.y
	check("gravity_scale 1.5 gives 1.5x the fall speed", absf(ratio - 1.5) < 0.02, "ratio %s" % ratio)

	var free := body(Vector2(1000, 2000), 0, 0)
	var damped := body(Vector2(1000, 2200), 0, 0)
	for b in [free, damped]:
		b.gravity_scale = 0.0
		b.linear_velocity = Vector2(600, 0)
	damped.linear_damp = 6.0
	root.add_child(free)
	root.add_child(damped)
	await ticks(1)
	var v1 := damped.linear_velocity.x
	await ticks(59)
	check("linear_damp makes the body stop sooner",
		damped.position.x - 1000.0 < (free.position.x - 1000.0) * 0.5,
		"free %s damped %s" % [free.position.x, damped.position.x])
	check("free body keeps its speed with default damp 0", is_equal_approx(free.linear_velocity.x, 600.0))
	# Pitfall: Godot damps by v *= 1 - damp / ticks_per_second each tick.
	check("damping per tick matches v * (1 - damp / 60)", absf(v1 - 600.0 * (1.0 - 6.0 / 60.0)) < 1.0, "v after 1 tick %s" % v1)

	# Pattern 4: layers and masks.
	var player := body(Vector2(560, 290), PhysicsLib.LAYER_PLAYER, PhysicsLib.LAYER_WORLD)
	player.name = "Player"
	var enemy := body(Vector2(560, 290), PhysicsLib.LAYER_ENEMY, PhysicsLib.LAYER_WORLD)
	enemy.name = "Enemy"
	root.add_child(player)
	root.add_child(enemy)
	await ticks(20)
	check("player and enemy both passed through the pickup zone",
		player.position.y > 320.0 and enemy.position.y > 320.0, "%s %s" % [player.position.y, enemy.position.y])
	check("pickup (mask = player) sees the player", "Player" in main.picked, str(main.picked))
	check("pickup ignores the enemy on another layer", not ("Enemy" in main.picked), str(main.picked))

	# Pattern 1: render interpolation.
	var mover := Node2D.new()
	root.add_child(mover)
	var vis: Node2D = load("res://interpolated_visual.gd").new()
	vis.body_path = NodePath("..")
	mover.add_child(vis)
	await ticks(2)
	vis.reset()
	mover.global_position += Vector2(60, 0)
	await ticks(1)
	var mid: Vector2 = vis.blend(0.5)
	check("visual is halfway between the last two physics states at alpha 0.5",
		mid.is_equal_approx(mover.global_position - Vector2(30, 0)), str(mid))
	mover.global_position = Vector2(5000, 0)
	vis.reset()
	check("reset after a teleport removes the smear", vis.blend(0.5).is_equal_approx(Vector2(5000, 0)))

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
