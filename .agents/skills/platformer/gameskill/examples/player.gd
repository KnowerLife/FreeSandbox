extends CharacterBody2D

# Feel values (skill defaults).
const TILE := 16.0
const JUMP_HEIGHT := 3.5 * TILE
const TIME_TO_APEX := 0.35
const FALL_MULT := 1.8
const COYOTE_TIME := 0.10
const JUMP_BUFFER := 0.12
const JUMP_CUT := 0.45
const APEX_THRESHOLD := 40.0
const APEX_GRAVITY_MULT := 0.5
const MAX_FALL_SPEED := 600.0
const RUN_SPEED := 140.0
const GROUND_ACCEL := 1800.0
const AIR_ACCEL := 1200.0
const WALL_COYOTE := 0.10
const WALL_JUMP_HEIGHT := 0.8 * JUMP_HEIGHT
const WALL_KICK_SPEED := 1.25 * RUN_SPEED
const WALL_STEER_LOCK := 0.12
const WALL_SLIDE_MAX_FALL := 0.2 * MAX_FALL_SPEED
const MAX_AIR_JUMPS := 0

# Derived physics.
var rise_gravity: float = (2.0 * JUMP_HEIGHT) / (TIME_TO_APEX * TIME_TO_APEX)
var fall_gravity: float = rise_gravity * FALL_MULT
var jump_velocity: float = -(2.0 * JUMP_HEIGHT) / TIME_TO_APEX
var wall_jump_velocity: float = -sqrt(2.0 * rise_gravity * WALL_JUMP_HEIGHT)

# State.
var coyote_timer: float = 0.0
var buffer_timer: float = 0.0
var wall_timer: float = 0.0
var steer_lock: float = 0.0
var wall_side: int = 0
var air_jumps_left: int = MAX_AIR_JUMPS
var on_floor: bool = false
var current_side: int = 0
var jump_released_this_tick: bool = false
var spawn_point: Vector2 = Vector2.ZERO

func _ready() -> void:
	spawn_point = global_position

func respawn() -> void:
	global_position = spawn_point
	velocity = Vector2.ZERO
	coyote_timer = 0.0
	buffer_timer = 0.0
	wall_timer = 0.0
	steer_lock = 0.0
	wall_side = 0
	air_jumps_left = MAX_AIR_JUMPS
	on_floor = false
	current_side = 0

# Called from _physics_process or tests. One fixed tick.
func step(delta: float, input_x: float, jump_pressed: bool, jump_held: bool) -> void:
	# Timers count down.
	coyote_timer = maxf(0.0, coyote_timer - delta)
	wall_timer = maxf(0.0, wall_timer - delta)
	buffer_timer = maxf(0.0, buffer_timer - delta)
	steer_lock = maxf(0.0, steer_lock - delta)

	if jump_pressed:
		buffer_timer = JUMP_BUFFER

	# Detect wall side from last move's contacts.
	var side: int = 0
	if is_on_wall():
		var n: Vector2 = get_wall_normal()
		if n.x > 0.5:
			side = -1
		elif n.x < -0.5:
			side = 1
	current_side = side

	if on_floor:
		coyote_timer = COYOTE_TIME
		air_jumps_left = MAX_AIR_JUMPS
		wall_timer = 0.0
	elif side != 0 and steer_lock == 0.0:
		wall_side = side
		wall_timer = WALL_COYOTE

	# Horizontal steering (skipped while steer-locked).
	if steer_lock == 0.0:
		var target: float = input_x * RUN_SPEED
		var accel: float = GROUND_ACCEL if on_floor else AIR_ACCEL
		velocity.x = move_toward(velocity.x, target, accel * delta)

	# Remove velocity into a current wall.
	if side != 0 and velocity.x * float(side) > 0.0:
		velocity.x = 0.0

	# Jump resolver: ground/coyote -> wall -> air.
	var jumped: bool = false
	if buffer_timer > 0.0:
		if on_floor or coyote_timer > 0.0:
			velocity.y = jump_velocity
			jumped = true
		elif wall_timer > 0.0 and steer_lock == 0.0:
			velocity.x = -float(wall_side) * WALL_KICK_SPEED
			velocity.y = wall_jump_velocity
			steer_lock = WALL_STEER_LOCK
			jumped = true
		elif air_jumps_left > 0:
			velocity.y = jump_velocity
			air_jumps_left -= 1
			jumped = true
	if jumped:
		buffer_timer = 0.0
		coyote_timer = 0.0
		wall_timer = 0.0

	# Variable height cut on release while rising.
	if jump_released_this_tick and velocity.y < 0.0:
		velocity.y *= JUMP_CUT
	jump_released_this_tick = false

	# Gravity: asymmetric, apex hang, terminal clamp.
	var g: float = fall_gravity if velocity.y > 0.0 else rise_gravity
	if not on_floor and absf(velocity.y) < APEX_THRESHOLD:
		g *= APEX_GRAVITY_MULT
	velocity.y += g * delta
	velocity.y = minf(velocity.y, MAX_FALL_SPEED)

	# Wall slide cap (after gravity).
	if not on_floor and side != 0 and velocity.y > 0.0 and input_x * float(side) > 0.0:
		velocity.y = minf(velocity.y, WALL_SLIDE_MAX_FALL)

	move_and_slide()
	on_floor = is_on_floor()

# Called by the host to signal a jump release this tick.
func notify_jump_release() -> void:
	jump_released_this_tick = true
