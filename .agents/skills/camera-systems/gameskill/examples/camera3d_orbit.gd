extends RefCounted
# 3D orbit: yaw/pitch rig, pitch clamp, ray-based collision pull-in.

const PITCH_MIN := -1.3962634  # -80 deg
const PITCH_MAX := 0.7853982   # +45 deg

var yaw := 0.0
var pitch := 0.0
var distance := 6.0
var sensitivity := 0.0025

func apply_look(rel: Vector2) -> void:
	yaw -= rel.x * sensitivity
	pitch = clampf(pitch - rel.y * sensitivity, PITCH_MIN, PITCH_MAX)

# Camera position behind pivot along yaw/pitch at given distance.
static func orbit_position(pivot: Vector3, yaw_v: float, pitch_v: float, dist: float) -> Vector3:
	var dir := Vector3(
		sin(yaw_v) * cos(pitch_v),
		sin(pitch_v),
		cos(yaw_v) * cos(pitch_v))
	return pivot + dir * dist

# Pull the camera in to the first hit distance (minus a small skin).
static func collision_distance(desired: float, hit_dist: float, skin: float) -> float:
	if hit_dist < 0.0:
		return desired
	return minf(desired, maxf(hit_dist - skin, 0.0))

func camera_position(pivot: Vector3, hit_dist: float) -> Vector3:
	var d := collision_distance(distance, hit_dist, 0.2)
	return orbit_position(pivot, yaw, pitch, d)
