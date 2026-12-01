# Floor + player; the label lists the current bindings. Press a key after
# clicking "Rebind jump" to rebind it (conflicts are rejected).
extends Node2D

var player: CharacterBody2D
var waiting_for: StringName = &""
@onready var info: Label = $Info

func _ready() -> void:
	Bindings.load_bindings()
	var floor := StaticBody2D.new()
	floor.position = Vector2(320, 320)
	var shape := CollisionShape2D.new()
	var rect := RectangleShape2D.new()
	rect.size = Vector2(640, 40)
	shape.shape = rect
	floor.add_child(shape)
	var vis := ColorRect.new()
	vis.size = rect.size
	vis.position = -rect.size / 2
	vis.color = Color("#3b4252")
	floor.add_child(vis)
	add_child(floor)
	player = CharacterBody2D.new()
	player.set_script(preload("res://player.gd"))
	player.position = Vector2(120, 200)
	var ps := CollisionShape2D.new()
	var pr := RectangleShape2D.new()
	pr.size = Vector2(24, 32)
	ps.shape = pr
	player.add_child(ps)
	var pv := ColorRect.new()
	pv.size = pr.size
	pv.position = -pr.size / 2
	pv.color = Color("#a3be8c")
	player.add_child(pv)
	add_child(player)
	refresh()

func refresh() -> void:
	var lines := PackedStringArray()
	for action in Bindings.game_actions():
		var names := PackedStringArray()
		for e in InputMap.action_get_events(action):
			names.append(e.as_text())
		lines.append("%s: %s" % [action, ", ".join(names)])
	info.text = "\n".join(lines)

func _unhandled_input(event: InputEvent) -> void:
	if waiting_for != &"" and Bindings.is_bindable(event):
		get_viewport().set_input_as_handled()
		Bindings.rebind(waiting_for, event)
		waiting_for = &""
		refresh()
