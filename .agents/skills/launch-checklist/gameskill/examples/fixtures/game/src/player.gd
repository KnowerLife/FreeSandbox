extends CharacterBody2D
# TODO: tune jump height
const API = "http://localhost:8080"
func _physics_process(delta):
	print("vel", velocity)
	move_and_slide()
