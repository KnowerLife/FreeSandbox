# BROKEN ON PURPOSE: Godot 3 habits (GameSkill godot4-guard example)
extends Area2D
class_name Beacon

signal lit

var is_lit = false setget set_lit

func _ready():
	connect("body_entered", self, "_on_body_entered")

func set_lit(v):
	is_lit = v
	update()

func _on_body_entered(body):
	if not is_lit and body is Keeper:
		self.is_lit = true
		emit_signal("lit")
