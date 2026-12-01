extends CharacterBody2D
class_name Keeper

@export var speed: float = 180.0

var _route: Array[Vector2] = []
var _target_index: int = 0
var _bob_time: float = 0.0

func _ready() -> void:
	var collision: CollisionShape2D = CollisionShape2D.new()
	var shape: CircleShape2D = CircleShape2D.new()
	shape.radius = 8.0
	collision.shape = shape
	add_child(collision)
	queue_redraw()

func set_route(points: Array[Vector2]) -> void:
	_route = points
	_target_index = 0

func _physics_process(delta: float) -> void:
	if _route.is_empty() or _target_index >= _route.size():
		velocity = Vector2.ZERO
		return

	var target: Vector2 = _route[_target_index]
	var dir: Vector2 = target - global_position
	if dir.length() < 4.0:
		_target_index += 1
		velocity = Vector2.ZERO
	else:
		velocity = dir.normalized() * speed

	move_and_slide()
	_bob_time += delta
	queue_redraw()

func _draw() -> void:
	var bob: float = sin(_bob_time * 4.0) * deg_to_rad(8.0)
	draw_circle(Vector2.ZERO, 6.0, Color(1.0, 0.85, 0.3))
	draw_circle(Vector2(sin(bob) * 3.0, -4.0), 3.0, Color(1.0, 0.9, 0.5))
