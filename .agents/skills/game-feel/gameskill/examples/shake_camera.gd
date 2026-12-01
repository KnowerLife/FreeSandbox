# Pattern 1 from SKILL.md: screen shake from decaying trauma, on the camera offset.
extends Camera2D

@export var decay := 1.2
@export var max_offset := Vector2(12, 8)
@export var max_roll := 0.1
var trauma := 0.0
var _t := 0.0

func _ready() -> void:
	ignore_rotation = false

func add_trauma(amount: float) -> void:
	trauma = clampf(trauma + amount, 0.0, 1.0)

func _process(dt: float) -> void:
	if trauma <= 0.0:
		return
	trauma = maxf(trauma - decay * dt, 0.0)
	var shake := trauma * trauma
	_t += dt * 30.0
	offset = Vector2(max_offset.x * shake * sin(_t * 1.7), max_offset.y * shake * sin(_t * 2.3))
	rotation = max_roll * shake * sin(_t * 1.1)
