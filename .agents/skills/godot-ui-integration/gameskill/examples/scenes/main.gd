## Entry and exit path: a button opens the shop overlay; closing it frees the
## overlay and gives focus back to the button.
extends Control

const SHOP := preload("res://scenes/shop.tscn")

var shop: Control

@onready var open_button: Button = $OpenShop


func _ready() -> void:
	open_button.pressed.connect(open_shop)
	open_button.grab_focus()


func open_shop() -> void:
	shop = SHOP.instantiate()
	shop.closed.connect(close_shop)
	add_child(shop)


func close_shop() -> void:
	shop.queue_free()
	shop = null
	open_button.grab_focus()
