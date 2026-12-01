# A test that hits a runtime error (method call on null). Without the -> bool
# guard it would be silently skipped and the run would exit 0.
extends SceneTree

var passed := 0
var failed := 0
var guarded := true

func _initialize() -> void:
	guarded = not ("--unguarded" in OS.get_cmdline_user_args())
	for t: String in ["test_null_call", "test_fine"]:
		var ok: Variant = call(t)
		if guarded and ok != true:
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

func test_null_call() -> bool:
	var node: Node = null
	node.get_name()
	return true

func test_fine() -> bool:
	assert_eq(2 + 2, 4, "fine")
	return true
