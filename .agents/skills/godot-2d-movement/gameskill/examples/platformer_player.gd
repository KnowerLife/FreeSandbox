# Pattern 1 (platformer) + pattern 4 (coyote time) from the skill's SKILL.md.
extends CharacterBody2D

@export var speed := 200.0
@export var jump_velocity := -400.0
@export var gravity := 1200.0
@export var coyote_time := 0.1
var _coyote := 0.0

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity.y += gravity * delta
		_coyote -= delta
	else:
		_coyote = coyote_time

	if Input.is_action_just_pressed("jump") and _coyote > 0.0:
		velocity.y = jump_velocity
		_coyote = 0.0

	var dir := Input.get_axis("move_left", "move_right")
	if dir != 0.0:
		velocity.x = dir * speed
	else:
		velocity.x = move_toward(velocity.x, 0.0, speed)

	move_and_slide()
