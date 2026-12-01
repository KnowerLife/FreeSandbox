extends RefCounted
# First-person: yaw on body, pitch on head, pitch clamped to +/-80 deg.

const PITCH_LIMIT := 1.3962634

var yaw := 0.0
var pitch := 0.0

func apply_look(rel: Vector2, sensitivity: float) -> void:
	yaw -= rel.x * sensitivity
	pitch = clampf(pitch - rel.y * sensitivity, -PITCH_LIMIT, PITCH_LIMIT)
