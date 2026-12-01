extends RefCounted
# Run state (wiped on death) vs profile state (persists). Permadeath resets the run.

var run_seed: int = 0
var depth: int = 1
var hp: int = 10
var alive: bool = true
var profile_best_depth: int = 0


func start_run(seed_value: int) -> void:
	run_seed = seed_value
	depth = 1
	hp = 10
	alive = true


func die() -> void:
	alive = false
	if depth > profile_best_depth:
		profile_best_depth = depth
	# Wipe run state; profile survives.
	run_seed = 0
	depth = 0
	hp = 0
