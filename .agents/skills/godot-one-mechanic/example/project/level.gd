extends Node2D
## Grey box for the cliff glider: flat boxes only, no art. Every number here is a level fact the playtests use.

const GREY := Color(0.55, 0.56, 0.6)
const DARK := Color(0.32, 0.33, 0.38)
## [x0, y_top, x1, y_bottom]
const BOXES := [
	[0.0, 400.0, 600.0, 540.0],      # start cliff
	[300.0, 352.0, 340.0, 400.0],    # a 48 px step: a plain jump clears it
	[900.0, 440.0, 1500.0, 540.0],   # far cliff, across a 300 px gap, 40 px lower
]
const GAP_X0 := 600.0
const GAP_X1 := 900.0
const SPAWN := Vector2(120.0, 380.0)

var player: CharacterBody2D


func _ready() -> void:
	RenderingServer.set_default_clear_color(Color(0.86, 0.88, 0.9))
	for b in BOXES:
		var body := StaticBody2D.new()
		var shape := CollisionShape2D.new()
		var rect := RectangleShape2D.new()
		rect.size = Vector2(b[2] - b[0], b[3] - b[1])
		shape.shape = rect
		body.position = Vector2((b[0] + b[2]) / 2.0, (b[1] + b[3]) / 2.0)
		body.add_child(shape)
		var poly := Polygon2D.new()
		var h := rect.size / 2.0
		poly.polygon = PackedVector2Array([-h, Vector2(h.x, -h.y), h, Vector2(-h.x, h.y)])
		poly.color = DARK if b[2] - b[0] < 100.0 else GREY
		body.add_child(poly)
		add_child(body)
	player = preload("res://player.tscn").instantiate()
	player.position = SPAWN
	add_child(player)
	var cam := Camera2D.new()
	cam.position = Vector2(750, 330)
	cam.zoom = Vector2(0.62, 0.62)
	add_child(cam)
