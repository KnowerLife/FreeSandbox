# Patterns 2 and 4 from the skill as small helpers.
class_name PhysicsLib

# Named layer bits, not magic numbers (pattern 4).
const LAYER_WORLD := 1 << 0
const LAYER_PLAYER := 1 << 1
const LAYER_ENEMY := 1 << 2
const LAYER_PICKUP := 1 << 3

const MAX_SPEED := 2400.0

# Pattern 2: cap velocity so one step cannot skip a thin collider.
static func cap_velocity(v: Vector2, max_speed := MAX_SPEED) -> Vector2:
	if v.length() > max_speed:
		return v.normalized() * max_speed
	return v

# Rule of thumb: speed / physics_hz must stay below the thinnest wall.
static func step_distance(speed: float, hz: int) -> float:
	return speed / float(hz)

static func needs_ccd(speed: float, hz: int, wall_thickness: float) -> bool:
	return step_distance(speed, hz) >= wall_thickness
