# Burns a fixed amount of CPU in _process so the profiler monitor can be checked.
extends Node

var burn_ms := 0.0

func _process(_dt: float) -> void:
	var t0 := Time.get_ticks_usec()
	while Time.get_ticks_usec() - t0 < burn_ms * 1000.0:
		pass
