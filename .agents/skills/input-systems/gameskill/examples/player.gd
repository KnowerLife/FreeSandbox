# Pattern 1 (actions, edge vs held) + pattern 3 (jump buffer + coyote time).
extends CharacterBody2D

const RUN_SPEED := 200.0
const JUMP_VELOCITY := -400.0
const GRAVITY := 1200.0
const BUFFER := 0.12
const COYOTE := 0.10
var _buffer_timer := 0.0
var _coyote_timer := 0.0
var jumps := 0

func _physics_process(dt: float) -> void:
	if not is_on_floor():
		velocity.y += GRAVITY * dt
	_buffer_timer -= dt
	_coyote_timer = COYOTE if is_on_floor() else _coyote_timer - dt
	if Input.is_action_just_pressed("jump"):
		_buffer_timer = BUFFER
	if _buffer_timer > 0.0 and _coyote_timer > 0.0:
		velocity.y = JUMP_VELOCITY
		_buffer_timer = 0.0
		_coyote_timer = 0.0
		jumps += 1
	var move := Input.get_axis("move_left", "move_right")
	velocity.x = move * RUN_SPEED
	move_and_slide()
