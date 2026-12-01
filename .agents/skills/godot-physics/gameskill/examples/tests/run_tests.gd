extends SceneTree

const PhysicsWorld = preload("res://physics_world.gd")

var failed: int = 0
var world: Node2D

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func _initialize() -> void:
	_run()

func _run() -> void:
	world = PhysicsWorld.new()
	root.add_child(world)
	await physics_frame
	await physics_frame

	# 1. Layer/mask bit math: player on layer 2, scans layer 1.
	check("player_layer_bit", world.player.get_collision_layer_value(2), "player not on layer 2")
	check("player_mask_world", world.player.get_collision_mask_value(1), "player does not scan world")
	check("player_mask_raw", world.player.collision_mask == 0b1, "raw mask %d" % world.player.collision_mask)

	# 2. Wall is on world layer, does not scan player (one-directional detection).
	check("wall_layer", world.wall.get_collision_layer_value(1), "wall not on layer 1")
	check("wall_no_player_mask", not world.wall.get_collision_mask_value(2), "wall should not scan player")

	# 3. RigidBody has a collision shape (pitfall: forgetting shape).
	var prop_shapes: int = world.prop.get_child_count()
	check("prop_has_shape", prop_shapes > 0 and world.prop.get_child(0) is CollisionShape2D, "prop missing CollisionShape2D")

	# 4. RigidBody falls under gravity and lands on floor (not moved by position).
	var y_before: float = world.prop.position.y
	for i in range(60):
		await physics_frame
	var y_after: float = world.prop.position.y
	check("prop_falls", y_after > y_before, "prop did not fall (%.1f -> %.1f)" % [y_before, y_after])
	check("prop_lands", y_after < 320.0, "prop fell through floor (y=%.1f)" % y_after)

	# 5. Impulse changes velocity (skill: apply_central_impulse).
	var v_before: Vector2 = world.prop.linear_velocity
	world.push_prop(Vector2.RIGHT, 200.0)
	await physics_frame
	var v_after: Vector2 = world.prop.linear_velocity
	check("impulse_changes_velocity", v_after.x > v_before.x, "impulse had no effect")

	# 6. CharacterBody move_and_slide floor detection.
	var on_floor: bool = world.step_player(Vector2(0, 200), 1.0 / 60.0)
	for i in range(30):
		await physics_frame
		on_floor = world.step_player(Vector2(0, 200), 1.0 / 60.0)
	check("player_on_floor", on_floor, "player never detected floor")

	# 7. Raycast hits the floor from above.
	var hit: Dictionary = world.ray_hit(Vector2(94, 280), Vector2(94, 340), 0b1)
	check("ray_hits_floor", not hit.is_empty(), "ray missed floor")
	if not hit.is_empty():
		var collider: Object = hit.get("collider")
		check("ray_collider_is_floor", collider == world.floor_body, "ray hit wrong collider")

	# 8. Raycast with wrong mask misses (layer/mask confusion pitfall).
	var miss: Dictionary = world.ray_hit(Vector2(94, 280), Vector2(94, 340), 0b1000)
	check("ray_mask_filters", miss.is_empty(), "ray ignored mask")

	# 9. Point query finds the wall.
	var pt: Array = world.point_hit(Vector2(550, 240), 0b1)
	check("point_hit_wall", pt.size() > 0, "point query found nothing at wall")

	# 10. Area2D body_entered fires when player enters zone.
	var hits_before: int = world.zone_hits
	world.player.position = Vector2(420, 260)
	for i in range(10):
		await physics_frame
	check("area_body_entered", world.zone_hits > hits_before, "Area2D did not fire body_entered")

	# 11. Area monitoring flag is on (pitfall: Area doesn't fire).
	check("area_monitoring", world.zone.monitoring, "zone.monitoring is false")

	# 12. RigidBody continuous_cd enabled (pitfall: tunneling).
	check("prop_ccd", world.prop.continuous_cd != RigidBody2D.CCD_MODE_DISABLED, "continuous_cd disabled")

	# 13. Ray excludes self (pitfall: self-hit).
	var self_hit: Dictionary = world.ray_hit(world.player.position, world.player.position + Vector2(0, 1), 0b10)
	check("ray_excludes_self", self_hit.is_empty(), "ray hit its own body")

	quit(1 if failed > 0 else 0)
