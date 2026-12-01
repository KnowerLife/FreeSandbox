extends Node2D

# Layer bits (1-based in helpers, raw masks below).
const LAYER_WORLD: int = 1
const LAYER_PLAYER: int = 2
const LAYER_PROPS: int = 3
const LAYER_TRIGGERS: int = 4

var player: CharacterBody2D
var prop: RigidBody2D
var wall: StaticBody2D
var floor_body: StaticBody2D
var zone: Area2D
var zone_hits: int = 0

func _ready() -> void:
	_build_floor()
	_build_wall()
	_build_player()
	_build_prop()
	_build_zone()

func _make_rect_shape(size: Vector2) -> CollisionShape2D:
	var shape := RectangleShape2D.new()
	shape.size = size
	var cs := CollisionShape2D.new()
	cs.shape = shape
	return cs

func _build_floor() -> void:
	floor_body = StaticBody2D.new()
	floor_body.name = "Floor"
	floor_body.position = Vector2(320, 320)
	floor_body.set_collision_layer_value(LAYER_WORLD, true)
	floor_body.add_child(_make_rect_shape(Vector2(640, 40)))
	add_child(floor_body)

func _build_wall() -> void:
	wall = StaticBody2D.new()
	wall.name = "Wall"
	wall.position = Vector2(550, 240)
	wall.set_collision_layer_value(LAYER_WORLD, true)
	wall.add_child(_make_rect_shape(Vector2(20, 120)))
	add_child(wall)

func _build_player() -> void:
	player = CharacterBody2D.new()
	player.name = "Player"
	player.position = Vector2(94, 280)
	player.set_collision_layer_value(LAYER_PLAYER, true)
	player.set_collision_mask_value(LAYER_WORLD, true)
	player.add_child(_make_rect_shape(Vector2(28, 40)))
	add_child(player)

func _build_prop() -> void:
	prop = RigidBody2D.new()
	prop.name = "Prop"
	prop.position = Vector2(300, 200)
	prop.set_collision_layer_value(LAYER_PROPS, true)
	prop.set_collision_mask_value(LAYER_WORLD, true)
	prop.set_collision_mask_value(LAYER_PROPS, true)
	prop.continuous_cd = RigidBody2D.CCD_MODE_CAST_SHAPE
	var circle := CircleShape2D.new()
	circle.radius = 14.0
	var cs := CollisionShape2D.new()
	cs.shape = circle
	prop.add_child(cs)
	add_child(prop)

func _build_zone() -> void:
	zone = Area2D.new()
	zone.name = "Zone"
	zone.position = Vector2(420, 260)
	zone.monitoring = true
	zone.monitorable = true
	zone.set_collision_layer_value(LAYER_TRIGGERS, true)
	zone.set_collision_mask_value(LAYER_PLAYER, true)
	zone.set_collision_mask_value(LAYER_PROPS, true)
	zone.add_child(_make_rect_shape(Vector2(120, 80)))
	zone.body_entered.connect(_on_zone_body_entered)
	add_child(zone)

func _on_zone_body_entered(body: Node2D) -> void:
	zone_hits += 1
	if body.has_method("take_damage"):
		body.take_damage(10)

# --- Reusable helpers (the skill's patterns) ---

# Apply a central impulse to a RigidBody (never set position directly).
func push_prop(direction: Vector2, strength: float) -> void:
	prop.apply_central_impulse(direction * strength)

# One-shot ray query from code; excludes self.
func ray_hit(from: Vector2, to: Vector2, mask: int) -> Dictionary:
	var space := get_world_2d().direct_space_state
	var query := PhysicsRayQueryParameters2D.create(from, to)
	query.collision_mask = mask
	query.exclude = [player.get_rid()] if player != null else []
	return space.intersect_ray(query)

# Point query: what body is at this world point?
func point_hit(point: Vector2, mask: int) -> Array[Dictionary]:
	var space := get_world_2d().direct_space_state
	var query := PhysicsPointQueryParameters2D.new()
	query.position = point
	query.collision_mask = mask
	return space.intersect_point(query, 1)

# Drive the CharacterBody with move_and_slide and report floor state.
func step_player(velocity: Vector2, delta: float) -> bool:
	player.velocity = velocity
	player.move_and_slide()
	return player.is_on_floor()
