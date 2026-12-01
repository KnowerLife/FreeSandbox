# Firefly Jar: counts three fireflies into a jar, prints the result and reports one
# deliberate error (a lid left open) for the agent to find in the debug output. It keeps
# running (a jar on screen) until stopped: godot-mcp only returns output while the game runs.
extends Node2D

var caught := 0


func _ready() -> void:
	for i in 3:
		caught += 1
		print("FIREFLY caught %d" % caught)
	push_error("jar lid left open: fireflies can escape")
	await get_tree().create_timer(0.5).timeout
	print("FIREFLY done, %d in the jar" % caught)
