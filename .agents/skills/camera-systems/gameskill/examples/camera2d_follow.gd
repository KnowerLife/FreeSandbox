extends RefCounted
# 2D follow rig: deadzone -> eased look-ahead -> exponential smoothing -> view clamp.

var deadzone_half := Vector2(48.0, 32.0)
var look_ahead_dist := 80.0
var look_ahead_ease := 0.25
var smooth_rate := 8.0

var focus := Vector2.ZERO
var lead := Vector2.ZERO
var camera := Vector2.ZERO

func reset(pos: Vector2) -> void:
	focus = pos
	lead = Vector2.ZERO
	camera = pos

# Frame-rate-independent smoothing factor.
static func smooth_factor(rate: float, dt: float) -> float:
	return 1.0 - exp(-rate * dt)

# Move focus by only the overflow beyond the deadzone box (per axis).
func update_focus(target_pos: Vector2) -> void:
	var to: Vector2 = target_pos - focus
	focus.x += clampf(absf(to.x) - deadzone_half.x, 0.0, INF) * signf(to.x)
	focus.y += clampf(absf(to.y) - deadzone_half.y, 0.0, INF) * signf(to.y)

# Ease the look-ahead offset toward the goal so direction flips don't snap.
func update_lead(velocity: Vector2, dt: float) -> void:
	var goal := Vector2.ZERO
	if velocity.length() > 0.001:
		goal = velocity.normalized() * look_ahead_dist
	var t := smooth_factor(1.0 / maxf(look_ahead_ease, 0.001), dt)
	lead = lead.lerp(goal, t)

# Clamp the VIEW (not the center) inside the level; center axis if level is smaller.
static func clamp_view(center: Vector2, level: Rect2, view_size: Vector2) -> Vector2:
	var half: Vector2 = view_size * 0.5
	var out := center
	if level.size.x <= view_size.x:
		out.x = level.position.x + level.size.x * 0.5
	else:
		out.x = clampf(center.x, level.position.x + half.x, level.end.x - half.x)
	if level.size.y <= view_size.y:
		out.y = level.position.y + level.size.y * 0.5
	else:
		out.y = clampf(center.y, level.position.y + half.y, level.end.y - half.y)
	return out

# Full step: target moved already; call after movement resolves.
func step(target_pos: Vector2, velocity: Vector2, dt: float, level: Rect2, view_size: Vector2) -> void:
	update_focus(target_pos)
	update_lead(velocity, dt)
	var desired: Vector2 = focus + lead
	var t := smooth_factor(smooth_rate, dt)
	camera = camera.lerp(desired, t)
	camera = clamp_view(camera, level, view_size)
