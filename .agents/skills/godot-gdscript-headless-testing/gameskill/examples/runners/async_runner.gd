# Pattern 2: a test that needs a frame and a timer. `root` is not in the tree
# during _initialize(), so wait one frame first; back the await with a guard.
extends SceneTree

var passed := 0
var failed := 0

func _initialize() -> void:
	await run_tests()
	print("Results: %d passed, %d failed" % [passed, failed])
	quit(1 if failed > 0 else 0)

func assert_eq(actual: Variant, expected: Variant, label: String) -> void:
	if actual == expected:
		passed += 1
	else:
		failed += 1
		push_error("FAIL %s: expected %s, got %s" % [label, expected, actual])

func run_tests() -> void:
	await process_frame
	var timer_node := Timer.new()
	timer_node.one_shot = true
	root.add_child(timer_node)
	var start := Time.get_ticks_msec()
	timer_node.start(0.1)
	await timer_node.timeout
	assert_eq(timer_node.is_stopped(), true, "timer_fires_once")
	assert_eq(Time.get_ticks_msec() - start >= 90, true, "waited about 0.1 s")
	timer_node.queue_free()
