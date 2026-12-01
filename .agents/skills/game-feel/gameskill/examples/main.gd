# A target box: press 1/2/3 for small/medium/large hits.
extends Node2D

@onready var camera: Camera2D = $Camera
@onready var juice: Node = $Juice
@onready var target: Node2D = $Target

func _ready() -> void:
	juice.camera = camera

func hit(tier: String) -> void:
	juice.feedback(target.position, tier)
	juice.pop(target)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed:
		match event.physical_keycode:
			KEY_1: hit("small")
			KEY_2: hit("medium")
			KEY_3: hit("large")
