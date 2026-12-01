# The pitfall: a bare assert() in _initialize() stops the function before quit(),
# so the process never exits. Only run this under a timeout.
extends SceneTree

func _initialize() -> void:
	assert(1 + 1 == 3, "bare assert")
	print("Results: reached quit")
	quit(0)
