extends RefCounted
# Trauma-based shake: offset = trauma^2 * seeded noise; decays over time.

var trauma := 0.0
var decay := 1.5
var max_offset := 12.0
var _rng := RandomNumberGenerator.new()

func _init(seed_value: int = 1234) -> void:
	_rng.seed = seed_value

func add(amount: float) -> void:
	trauma = clampf(trauma + amount, 0.0, 1.0)

func update(dt: float) -> void:
	trauma = maxf(trauma - decay * dt, 0.0)

func offset() -> Vector2:
	var amp := trauma * trauma * max_offset
	return Vector2(_rng.randf_range(-1.0, 1.0), _rng.randf_range(-1.0, 1.0)) * amp
