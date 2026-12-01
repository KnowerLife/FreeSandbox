# Pattern 1 (instance at runtime), 2 (safe node access) and 4 (change scene).
extends Node2D

const BULLET := preload("res://bullet.tscn")

@onready var label: Label = $UI/Label
@onready var score_label: Label = %ScoreLabel

func _ready() -> void:
	GameState.score_changed.connect(_on_score_changed)
	_on_score_changed(GameState.score)

func shoot(at: Vector2, dir: Vector2) -> Node2D:
	var bullet := BULLET.instantiate()
	bullet.position = at
	bullet.direction = dir
	$Bullets.add_child(bullet)
	return bullet

func remove_optional() -> bool:
	var optional := get_node_or_null("Maybe/Missing")
	if optional:
		optional.queue_free()
		return true
	return false

func _on_score_changed(value: int) -> void:
	score_label.text = "Score: %d" % value

func go_to_level_2() -> void:
	get_tree().change_scene_to_file("res://levels/level_2.tscn")
