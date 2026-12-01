extends RefCounted
# Pure shooting math: falloff, spread, recoil, TTK. No nodes, easy to test.

const RANGE := 100.0
const NEAR := 20.0
const FAR := 60.0
const MIN_MULT := 0.4
const HEADSHOT_MULT := 2.0
const BASE_SPREAD := 0.0
const SPREAD_PER_SHOT := 0.02
const MAX_SPREAD := 0.12
const SPREAD_RECOVER := 0.15
const RECOIL_RECOVER := 6.0
const PATTERN_RESET := 0.35
# Fixed, learnable recoil pattern (radians, positive = up).
const RECOIL_PATTERN := [0.02, 0.025, 0.03, 0.02, 0.015]

var current_spread: float = BASE_SPREAD
var recoil_offset: float = 0.0
var shot_index: int = 0
var time_since_last_shot: float = 999.0
var rng := RandomNumberGenerator.new()


func _init(seed_value: int = 12345) -> void:
	rng.seed = seed_value


# Full damage to NEAR, lerp to MIN_MULT by FAR.
static func falloff(d: float) -> float:
	if d <= NEAR:
		return 1.0
	if d >= FAR:
		return MIN_MULT
	var t: float = (d - NEAR) / (FAR - NEAR)
	return lerpf(1.0, MIN_MULT, t)


# Damage for a hit at distance d, optionally a headshot.
static func damage_for(base_damage: float, d: float, is_head: bool) -> float:
	var dmg: float = base_damage * falloff(d)
	if is_head:
		dmg *= HEADSHOT_MULT
	return dmg


# TTK: first shot at t=0.
static func shots_to_kill(target_hp: float, damage_per_shot: float) -> int:
	if damage_per_shot <= 0.0:
		return 9999
	return int(ceilf(target_hp / damage_per_shot))


static func ttk_seconds(target_hp: float, damage_per_shot: float, fire_rate: float) -> float:
	if fire_rate <= 0.0:
		return 9999.0
	var shots: int = shots_to_kill(target_hp, damage_per_shot)
	return float(shots - 1) / fire_rate


# Uniform cone sample: sqrt for uniform disc, yaw/pitch from cos/sin.
func apply_spread(dir: Vector3, spread_rad: float) -> Vector3:
	if spread_rad <= 0.0:
		return dir
	var r: float = spread_rad * sqrt(rng.randf())
	var theta: float = rng.randf() * TAU
	var yaw: float = r * cos(theta)
	var pitch: float = r * sin(theta)
	var basis := Basis.from_euler(Vector3(pitch, yaw, 0.0))
	return (basis * dir).normalized()


# Called on each shot: grow spread, advance recoil pattern.
func on_fire() -> void:
	var idx: int = mini(shot_index, RECOIL_PATTERN.size() - 1)
	var kick: float = RECOIL_PATTERN[idx]
	recoil_offset += kick
	shot_index += 1
	current_spread = minf(current_spread + SPREAD_PER_SHOT, MAX_SPREAD)
	time_since_last_shot = 0.0


# Per-frame recovery; recoil decays to zero, spread shrinks to base.
func tick(dt: float) -> void:
	time_since_last_shot += dt
	current_spread = maxf(BASE_SPREAD, current_spread - SPREAD_RECOVER * dt)
	recoil_offset = move_toward(recoil_offset, 0.0, RECOIL_RECOVER * dt)
	if time_since_last_shot > PATTERN_RESET:
		shot_index = 0
