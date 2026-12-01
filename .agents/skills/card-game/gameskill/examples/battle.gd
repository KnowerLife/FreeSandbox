extends RefCounted
# Zones, seeded shuffle, draw/reshuffle, turn structure, atomic play, LIFO effect stack.

const Cards = preload("res://cards.gd")

const START_HAND: int = 5
const DRAW_PER_TURN: int = 1
const HAND_LIMIT: int = 10
const BASE_ENERGY: int = 3
const PHASES: Array = ["untap", "draw", "main", "end"]

var rng: RandomNumberGenerator
var deck: Array = []
var hand: Array = []
var discard: Array = []
var exhaust: Array = []
var play: Array = []
var energy: int = 0
var block: int = 0
var target_hp: int = 30
var phase: String = "untap"
var stack: Array = []  # LIFO: last pushed resolves first
var turn: int = 0

func _init(seed_value: int = 1234) -> void:
	rng = RandomNumberGenerator.new()
	rng.seed = seed_value

func build_deck() -> void:
	deck.clear()
	hand.clear()
	discard.clear()
	exhaust.clear()
	play.clear()
	var ids: Array = ["ember", "ember", "ember", "spark", "spark", "ward", "ward",
		"insight", "insight", "surge", "heavy", "cinder", "mend"]
	for i in ids.size():
		deck.append(Cards.get_card(String(ids[i]), i))
	shuffle_deck()

# Fisher-Yates, j in 0..i inclusive (randi_range includes both ends).
func shuffle_deck() -> void:
	var n: int = deck.size()
	for i in range(n - 1, 0, -1):
		var j: int = rng.randi_range(0, i)
		var tmp: Variant = deck[i]
		deck[i] = deck[j]
		deck[j] = tmp

func draw(n: int) -> int:
	var drawn: int = 0
	for _k in range(n):
		if deck.is_empty():
			if discard.is_empty():
				return drawn  # deck-out: no reshuffle possible
			deck.append_array(discard)
			discard.clear()
			shuffle_deck()
		if hand.size() >= HAND_LIMIT:
			discard.append(deck.pop_back())  # over hand limit: burn to discard
		else:
			hand.append(deck.pop_back())
			drawn += 1
	return drawn

func start_turn() -> void:
	turn += 1
	phase = "untap"
	energy = BASE_ENERGY
	block = 0
	phase = "draw"
	draw(DRAW_PER_TURN)
	phase = "main"

func end_turn() -> void:
	phase = "end"
	while hand.size() > HAND_LIMIT:
		discard.append(hand.pop_back())
	phase = "untap"

func can_play(index: int) -> bool:
	if index < 0 or index >= hand.size():
		return false
	var card: Dictionary = hand[index]
	return energy >= int(card["cost"])

# Atomic: validate cost first, then pay, move, resolve. Failed play leaves state untouched.
func play_card(index: int) -> bool:
	if not can_play(index):
		return false
	var card: Dictionary = hand[index]
	energy -= int(card["cost"])
	hand.remove_at(index)
	var ctx: Dictionary = {"target_hp": target_hp, "block": block, "energy": energy,
		"draw_pending": 0, "exhaust_self": false}
	var effects: Array = card["effects"]
	# Push in listed order; LIFO means last listed resolves first.
	for fx in effects:
		stack.append({"fx": fx, "ctx": ctx})
	resolve_stack()
	target_hp = int(ctx["target_hp"])
	block = int(ctx["block"])
	energy = int(ctx["energy"])
	if int(ctx["draw_pending"]) > 0:
		draw(int(ctx["draw_pending"]))
	if bool(ctx["exhaust_self"]):
		exhaust.append(card)
	else:
		discard.append(card)
	return true

func resolve_stack() -> void:
	while not stack.is_empty():
		var entry: Dictionary = stack.pop_back()
		Cards.apply_op(entry["fx"], entry["ctx"])

func all_cards() -> Array:
	var out: Array = []
	out.append_array(deck)
	out.append_array(hand)
	out.append_array(discard)
	out.append_array(exhaust)
	out.append_array(play)
	return out

func zone_counts() -> Dictionary:
	return {"deck": deck.size(), "hand": hand.size(), "discard": discard.size(),
		"exhaust": exhaust.size()}
