# Patterns 1 and 5: anchored HUD, hearts in a container, updates by signal.
extends Control

@onready var score: Label = $Margin/Score
@onready var hearts: HBoxContainer = $Margin/Hearts
@onready var bar: ProgressBar = $Margin/HealthBar
var updates := 0

func bind(player: Player) -> void:
	player.health_changed.connect(_on_health_changed)
	for i in player.max_health:
		var h := ColorRect.new()
		h.custom_minimum_size = Vector2(32, 32)
		h.color = Color(0.9, 0.3, 0.35)
		hearts.add_child(h)
	_on_health_changed(player.health, player.max_health)

func _on_health_changed(current: int, max_health: int) -> void:
	updates += 1
	bar.value = float(current) / max_health
	for i in hearts.get_child_count():
		(hearts.get_child(i) as ColorRect).modulate.a = 1.0 if i < current else 0.2
