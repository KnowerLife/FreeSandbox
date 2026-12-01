## Shop overlay. shop.tscn holds the whole composition; this script binds data,
## focus and the buy / close paths without moving or creating layout nodes.
extends Control

signal closed

const ITEMS := [
	{"id": "sword", "name": "Sword", "price": 120},
	{"id": "shield", "name": "Shield", "price": 90},
	{"id": "crown", "name": "Crown", "price": 900},
]

var coins := 300

@onready var coins_label: Label = $ShopPanel/CoinsLabel
@onready var cards: Array[ItemCard] = [$ShopPanel/Cards/Card1, $ShopPanel/Cards/Card2, $ShopPanel/Cards/Card3]
@onready var close_button: Button = $ShopPanel/CloseButton


func _ready() -> void:
	for card in cards:
		card.buy_pressed.connect(buy)
	close_button.pressed.connect(close)
	refresh()
	cards[0].buy_button.grab_focus()


func refresh() -> void:
	coins_label.text = "Coins: %d" % coins
	for i in cards.size():
		cards[i].bind(ITEMS[i], coins)


func buy(id: String) -> void:
	for item in ITEMS:
		if item.id == id and coins >= int(item.price):
			coins -= int(item.price)
	refresh()


func close() -> void:
	closed.emit()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		close()
