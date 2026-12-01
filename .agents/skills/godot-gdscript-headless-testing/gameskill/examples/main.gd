# Shows what CI sees: each runner, the command, and the exit code it gives.
# The codes are the ones tests/run_tests.gd checks; the combo checks run live.
extends Node2D

const Combo = preload("res://combo.gd")
const ROWS := [
	["pass_runner.gd", "Results: 5 passed, 0 failed", 0],
	["fail_runner.gd", "Results: 1 passed, 1 failed", 1],
	["runtime_error_runner.gd", "-> bool guard counts the crash", 1],
	["async_runner.gd", "await process_frame + Timer", 0],
	["bare_assert_runner.gd", "never quits: killed by timeout", 124],
	["class_name_runner.gd", "fresh checkout, after --import", 0],
]

func _draw() -> void:
	var font := ThemeDB.fallback_font
	draw_rect(Rect2(0, 0, 640, 360), Color(0.09, 0.1, 0.13))
	draw_string(font, Vector2(24, 36), "godot --headless --path . --script res://runners/<runner>.gd", HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color(0.75, 0.85, 1))
	for i in ROWS.size():
		var row: Array = ROWS[i]
		var y := 74 + i * 40
		var code: int = row[2]
		var col := Color(0.3, 0.75, 0.45) if code == 0 else Color(0.9, 0.35, 0.35)
		draw_rect(Rect2(24, y - 22, 592, 32), Color(0.14, 0.15, 0.19))
		draw_rect(Rect2(24, y - 22, 6, 32), col)
		draw_string(font, Vector2(40, y), String(row[0]), HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color.WHITE)
		draw_string(font, Vector2(250, y), String(row[1]), HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(0.8, 0.8, 0.85))
		draw_string(font, Vector2(560, y), "exit %d" % code, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, col)
	var c: RefCounted = Combo.new()
	for k in 12:
		c.hit(10)
	draw_string(font, Vector2(24, 340), "live: 12 hits x10 -> score %d, multiplier x%d" % [c.score, c.multiplier()], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(0.95, 0.8, 0.3))
