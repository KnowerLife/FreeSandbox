extends Node2D

const KeeperScript = preload("res://keeper.gd")
const BeaconScript = preload("res://beacon.gd")

var lit_count: int = 0

func _ready() -> void:
	var keeper: Keeper = KeeperScript.new()
	keeper.position = Vector2(40, 160)
	add_child(keeper)

	var beacon_positions: Array[Vector2] = [
		Vector2(140, 100),
		Vector2(260, 200),
		Vector2(380, 120)
	]

	var route: Array[Vector2] = []
	for pos: Vector2 in beacon_positions:
		var beacon: Beacon = BeaconScript.new()
		beacon.position = pos
		add_child(beacon)
		beacon.lit.connect(_on_beacon_lit)
		route.append(pos)

	keeper.set_route(route)
	# BROKEN ON PURPOSE: parses fine, fails when it runs (no child called Lantern)
	var lantern: Node2D = get_node("Lantern")
	lantern.visible = true
	queue_redraw()

func _draw() -> void:
	draw_rect(Rect2(0, 0, 480, 320), Color(0.06, 0.07, 0.1))

func _on_beacon_lit() -> void:
	lit_count += 1
	print("BEACON KEEPER: lit %d/3" % lit_count)
	if lit_count == 3:
		print("BEACON KEEPER: all 3 beacons lit at frame %d" % Engine.get_process_frames())
		await get_tree().create_timer(0.2).timeout
		get_tree().quit()
