# One deliberately wrong expectation: the runner keeps going, reports it and exits 1.
extends SceneTree

const Combo = preload("res://combo.gd")

var passed := 0
var failed := 0

func _initialize() -> void:
	for t: String in ["test_wrong_expectation", "test_after_the_failure"]:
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

func test_wrong_expectation() -> bool:
	var c: RefCounted = Combo.new()
	c.hit(10)
	assert_eq(c.score, 20, "deliberately wrong: one hit at x1 is 10")
	return true

func test_after_the_failure() -> bool:
	assert_eq(1 + 1, 2, "tests after a failure still run")
	return true
