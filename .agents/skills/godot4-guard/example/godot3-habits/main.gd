# BROKEN ON PURPOSE: Godot 3 habits (GameSkill godot4-guard example)
extends Node2D

var KeeperScene = preload("res://keeper.gd")
var lit_count = 0

func _ready():
	var keeper = KeeperScene.new()
	add_child(keeper)
	var marker = Position2D.new()
	add_child(marker)
	yield(get_tree().create_timer(0.2), "timeout")
	get_tree().change_scene("res://main.tscn")
