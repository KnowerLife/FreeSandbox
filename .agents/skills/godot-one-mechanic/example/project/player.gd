extends CharacterBody2D
## The player owns no rules. Each child node under it is one mechanic with its own file, numbers and playtest.
## Mechanics run in tree order every physics frame, then the body moves once.


func _physics_process(delta: float) -> void:
	for m in get_children():
		if m.has_method("mechanic_step") and m.enabled:
			m.mechanic_step(self, delta)
	move_and_slide()
