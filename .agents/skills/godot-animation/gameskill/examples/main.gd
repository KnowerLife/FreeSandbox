extends Node2D
## Visual demo: a clip player, a state tree, and a tweened marker.

const ClipPlayer = preload("res://clip_player.gd")
const StateTree = preload("res://state_tree.gd")
const TweenKit = preload("res://tween_kit.gd")

var clip: Node
var tree: Node
var kit: Node
var marker: Node2D
var _font: Font

func _ready() -> void:
	_font = ThemeDB.fallback_font

	clip = ClipPlayer.new()
	clip.name = "ClipPlayer"
	add_child(clip)

	tree = StateTree.new()
	tree.name = "StateTree"
	add_child(tree)

	kit = TweenKit.new()
	kit.name = "TweenKit"
	add_child(kit)

	marker = Node2D.new()
	marker.name = "Marker"
	marker.position = Vector2(80, 300)
	add_child(marker)

	clip.play_swing()
	tree.set_state(&"run")
	kit.pop_in(marker)

func _process(_delta: float) -> void:
	queue_redraw()

func _draw() -> void:
	draw_rect(Rect2(0, 0, 640, 360), Color(0.10, 0.11, 0.14))
	# Clip player lane.
	draw_rect(Rect2(20, 40, 600, 60), Color(0.18, 0.20, 0.26))
	draw_string(_font, Vector2(24, 34), "AnimationPlayer clip (position:x 0->100)",
		HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.8, 0.85, 0.95))
	var px: float = clip.get_parent().position.x if false else 0.0
	px = position.x
	draw_circle(Vector2(40 + px * 5.0, 70), 10, Color(0.95, 0.7, 0.3))
	# State tree lane.
	draw_rect(Rect2(20, 130, 600, 60), Color(0.18, 0.20, 0.26))
	draw_string(_font, Vector2(24, 124), "AnimationTree state: " + String(tree.current_state()),
		HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.8, 0.85, 0.95))
	draw_circle(Vector2(320, 160), 14, Color(0.4, 0.8, 0.6))
	# Tween marker.
	draw_rect(Rect2(20, 220, 600, 120), Color(0.18, 0.20, 0.26))
	draw_string(_font, Vector2(24, 214), "Tween pop-in marker",
		HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.8, 0.85, 0.95))
	draw_circle(marker.position, 12.0 * marker.scale.x, Color(0.6, 0.6, 0.95, marker.modulate.a))
