extends Node
## Mechanic 1: run and jump. Playtests: move_speed, jump_apex, clears_step, lands_on_start_cliff.

@export var enabled := true
@export var run_speed := 220.0        ## px/s on the ground and in the air
@export var gravity := 1200.0         ## px/s^2
@export var jump_velocity := 420.0    ## px/s upward: apex = v^2 / 2g = 73.5 px (about 77 px at 60 Hz)
@export var coyote_time := 0.1        ## s after leaving a ledge when a jump still counts

var _since_floor := 0.0
var _was_held := false   ## edge detection here, so a jump is one press however input arrives


func mechanic_step(p: CharacterBody2D, delta: float) -> void:
	var dir := Input.get_axis("left", "right")
	p.velocity.x = dir * run_speed
	if p.is_on_floor():
		_since_floor = 0.0
	else:
		_since_floor += delta
		p.velocity.y += gravity * delta
	var held := Input.is_action_pressed("jump")
	if held and not _was_held and _since_floor <= coyote_time:
		p.velocity.y = -jump_velocity
		_since_floor = coyote_time + 1.0
	_was_held = held
