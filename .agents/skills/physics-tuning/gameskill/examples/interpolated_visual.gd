# Pattern 1: physics on the fixed step, visual lerped between ticks.
# Uses a hand-rolled lerp so it works without the project-wide setting.
extends Node2D

@export var body_path: NodePath
var _prev := Vector2.ZERO
var _curr := Vector2.ZERO
@onready var body: Node2D = get_node(body_path)

func _ready() -> void:
	top_level = true
	_prev = body.global_position
	_curr = _prev

func _physics_process(_dt: float) -> void:
	_prev = _curr
	_curr = body.global_position

func _process(_dt: float) -> void:
	global_position = blend(Engine.get_physics_interpolation_fraction())

func blend(alpha: float) -> Vector2:
	return _prev.lerp(_curr, alpha)

# Call after teleporting the body so the visual does not smear across.
func reset() -> void:
	_prev = body.global_position
	_curr = _prev
	global_position = _curr
