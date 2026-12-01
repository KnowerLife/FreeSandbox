extends Area2D

signal touched

func _ready() -> void:
	body_entered.connect(_on_body_entered)

func _on_body_entered(body: Node) -> void:
	if body.has_method("respawn"):
		touched.emit()
		body.call("respawn")
