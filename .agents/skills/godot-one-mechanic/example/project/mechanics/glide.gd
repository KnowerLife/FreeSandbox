extends Node
## Mechanic 2: glide. Hold jump while falling to cap the fall speed. Only touches velocity.y while falling,
## so mechanic 1's jump is unchanged. Playtests: glide_caps_fall, gap_needs_glide, glide_crosses_gap, release_drops.

@export var enabled := true
@export var max_fall_speed := 90.0    ## px/s while gliding


func mechanic_step(p: CharacterBody2D, _delta: float) -> void:
	if not p.is_on_floor() and p.velocity.y > max_fall_speed and Input.is_action_pressed("jump"):
		p.velocity.y = max_fall_speed
