extends CharacterBody3D
# CharacterBody3D on a StaticBody3D floor: gravity + move_and_slide.

const GRAVITY := 9.8
const SPEED := 4.0

var move_dir := Vector3.ZERO

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity.y -= GRAVITY * delta
	else:
		velocity.y = 0.0
	var horizontal := move_dir * SPEED
	velocity.x = horizontal.x
	velocity.z = horizontal.z
	move_and_slide()
