# Headless checks for the godot-nodes-scenes example.
# godot --headless --path . -s tests/run_tests.gd
extends SceneTree

var passed := 0
var failed := 0

func check(name: String, ok: bool, detail := "") -> void:
	if ok:
		passed += 1
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func _initialize() -> void:
	await process_frame
	var state := root.get_node_or_null("GameState")
	check("autoload GameState is in the tree before the main scene", state != null)

	var main: Node2D = load("res://main.tscn").instantiate()
	root.add_child(main)
	current_scene = main
	await process_frame
	check("@onready $UI/Label resolves", main.label != null and main.label.text != "")
	check("%ScoreLabel unique name resolves", main.score_label != null)

	var bullets: Array[Node2D] = []
	for i in 5:
		bullets.append(main.shoot(Vector2(20, 60 + i * 20), Vector2.RIGHT))
	check("instantiate() + add_child() spawns 5 bullets", main.get_node("Bullets").get_child_count() == 5)
	check("each instance is its own node", bullets[0] != bullets[1] and bullets[0].get_parent() == bullets[1].get_parent())

	state.add_score(10)
	check("autoload signal updates the UI", main.score_label.text == "Score: 10", main.score_label.text)

	check("get_node_or_null returns null for a missing path", not main.remove_optional())

	var doomed := bullets[0]
	doomed.queue_free()
	check("queue_free() keeps the node valid until the frame ends", is_instance_valid(doomed))
	await process_frame
	check("is_instance_valid() is false after the frame", not is_instance_valid(doomed))

	for b in bullets.slice(1):
		b.position.x = 701.0
	await process_frame
	await process_frame
	check("bullets free themselves off screen", main.get_node("Bullets").get_child_count() == 0, str(main.get_node("Bullets").get_child_count()))

	main.go_to_level_2()
	await process_frame
	await process_frame
	check("change_scene_to_file swaps in level 2", current_scene != null and current_scene.name == "Level2", str(current_scene))
	check("autoload state survives the scene change", state.score == 110, str(state.score))

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
