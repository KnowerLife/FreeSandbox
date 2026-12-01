# Uses the ComboMeter class_name. On a fresh checkout this only works after
#   godot --headless --path . --import
extends SceneTree

func _initialize() -> void:
	var c := ComboMeter.new()
	c.hit(3)
	print("Results: %d passed, %d failed" % [1 if c.score == 3 else 0, 0 if c.score == 3 else 1])
	quit(0 if c.score == 3 else 1)
