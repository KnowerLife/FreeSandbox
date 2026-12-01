## One shop card. The layout lives in item_card.tscn; this script only fills data.
class_name ItemCard
extends NinePatchRect

signal buy_pressed(id: String)

var item_id := ""

@onready var name_label: Label = $NameLabel
@onready var price_label: Label = $PriceLabel
@onready var buy_button: Button = $BuyButton


func _ready() -> void:
	buy_button.pressed.connect(func() -> void: buy_pressed.emit(item_id))


func bind(item: Dictionary, coins: int) -> void:
	item_id = item.id
	name_label.text = item.name
	price_label.text = str(item.price)
	buy_button.disabled = coins < int(item.price)
	buy_button.text = "Buy" if not buy_button.disabled else "Too expensive"
