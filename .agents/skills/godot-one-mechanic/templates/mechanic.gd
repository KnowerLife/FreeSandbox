extends Node
## Mechanic N: <name>. One job. Playtests: <names>.
## The player calls mechanic_step every physics frame, in tree order, then moves once.

@export var enabled := true
@export var some_number := 1.0   ## unit and why this value


func mechanic_step(p: CharacterBody2D, delta: float) -> void:
	pass
