# Pattern 1: SceneTree runner with its own counters and an explicit quit(code).
#   godot --headless --path . --script res://runners/pass_runner.gd
extends SceneTree

const Combo = preload("res://combo.gd")

var passed := 0
var failed := 0

func _initialize() -> void:
	for t: String in ["test_starts_at_x1", "test_multiplier_steps", "test_cap", "test_miss_resets"]:
		if call(t) != true:
			failed += 1
			push_error("FAIL %s: did not finish (runtime error?)" % t)
	print("Results: %d passed, %d failed" % [passed, failed])
	quit(1 if failed > 0 else 0)

func assert_eq(actual: Variant, expected: Variant, label: String) -> void:
	if actual == expected:
		passed += 1
	else:
		failed += 1
		push_error("FAIL %s: expected %s, got %s" % [label, expected, actual])

func test_starts_at_x1() -> bool:
	var c: RefCounted = Combo.new()
	assert_eq(c.multiplier(), 1, "starts at x1")
	return true

func test_multiplier_steps() -> bool:
	var c: RefCounted = Combo.new()
	for i in 5:
		c.hit(10)
	assert_eq(c.multiplier(), 2, "x2 after 5 hits")
	assert_eq(c.score, 60, "4 hits at x1, the 5th already at x2")
	return true

func test_cap() -> bool:
	var c: RefCounted = Combo.new()
	for i in 100:
		c.hit(1)
	assert_eq(c.multiplier(), 4, "capped at x4")
	return true

func test_miss_resets() -> bool:
	var c: RefCounted = Combo.new()
	for i in 7:
		c.hit(1)
	c.miss()
	assert_eq(c.multiplier(), 1, "miss resets to x1")
	return true
