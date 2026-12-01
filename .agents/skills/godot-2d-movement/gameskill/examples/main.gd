# Builds a small level in code: a floor with a ledge gap, a platformer
# player and a top-down player. Arrow keys move, Space jumps.
extends Node2D

const PLATFORMER := preload("res://platformer_player.gd")
const TOPDOWN := preload("res://topdown_player.gd")

var platformer: CharacterBody2D
var topdown: CharacterBody2D

func _ready() -> void:
	_block(Vector2(0, 300), Vector2(300, 40), Color("#3b4252"))
	_block(Vector2(380, 300), Vector2(260, 40), Color("#3b4252"))
	platformer = _body(PLATFORMER, Vector2(60, 260), Color("#88c0d0"))
	topdown = _body(TOPDOWN, Vector2(500, 120), Color("#ebcb8b"))

func _block(pos: Vector2, size: Vector2, color: Color) -> void:
	var body := StaticBody2D.new()
	body.position = pos + size / 2
	var shape := CollisionShape2D.new()
	var rect := RectangleShape2D.new()
	rect.size = size
	shape.shape = rect
	body.add_child(shape)
	var visual := ColorRect.new()
	visual.size = size
	visual.position = -size / 2
	visual.color = color
	body.add_child(visual)
	add_child(body)

func _body(script: Script, pos: Vector2, color: Color) -> CharacterBody2D:
	var body := CharacterBody2D.new()
	body.set_script(script)
	body.position = pos
	var shape := CollisionShape2D.new()
	var rect := RectangleShape2D.new()
	rect.size = Vector2(24, 32)
	shape.shape = rect
	body.add_child(shape)
	var visual := ColorRect.new()
	visual.size = Vector2(24, 32)
	visual.position = Vector2(-12, -16)
	visual.color = color
	body.add_child(visual)
	add_child(body)
	return body
