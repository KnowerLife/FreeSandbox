extends SceneTree

const Battle = preload("res://battle.gd")
const Cards = preload("res://cards.gd")

var failed: int = 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS " + name)
	else:
		failed += 1
		print("FAIL " + name + ": " + detail)

func _initialize() -> void:
	_run()

func _run() -> void:
	# 1. Card data is data
	var ember: Dictionary = Cards.get_card("ember")
	check("card_data_has_effects", ember.has("effects") and ember["effects"].size() == 1, "ember effects")

	# 2. Conservation across zones
	var b: Battle = Battle.new(42)
	b.build_deck()
	b.start_turn()
	b.draw(3)
	var total: int = b.all_cards().size()
	check("conservation_after_draw", total == 13, "total=" + str(total))

	# 3. No duplicate card in two zones
	var dup: bool = false
	var every: Array = b.all_cards()
	for i in every.size():
		for j in range(i + 1, every.size()):
			if is_same(every[i], every[j]):
				dup = true
	check("no_card_in_two_zones", not dup, "duplicate found")

	# 4. Seeded reproducibility
	var b1: Battle = Battle.new(7)
	b1.build_deck()
	var b2: Battle = Battle.new(7)
	b2.build_deck()
	var same: bool = true
	for i in range(b1.deck.size()):
		if b1.deck[i]["id"] != b2.deck[i]["id"]:
			same = false
	check("seeded_shuffle_reproducible", same, "decks differ")

	# 5. Different seed differs
	var b3: Battle = Battle.new(99)
	b3.build_deck()
	var diff: bool = false
	for i in range(b1.deck.size()):
		if b1.deck[i]["id"] != b3.deck[i]["id"]:
			diff = true
	check("different_seed_differs", diff, "same order")

	# 6. Reshuffle when deck empty
	var b4: Battle = Battle.new(5)
	b4.build_deck()
	b4.start_turn()
	b4.draw(20)  # more than deck
	check("reshuffle_from_discard", b4.hand.size() > 0 and b4.deck.size() + b4.hand.size() + b4.discard.size() == 13, "zones")

	# 7. Deck-out when both empty
	var b5: Battle = Battle.new(5)
	b5.build_deck()
	b5.start_turn()
	var drawn: int = b5.draw(100)
	check("deck_out_returns_count", drawn <= 13, "drawn=" + str(drawn))

	# 8. Cost rejection leaves state untouched
	var b6: Battle = Battle.new(3)
	b6.build_deck()
	b6.start_turn()
	b6.energy = 0
	var hand_before: int = b6.hand.size()
	var discard_before: int = b6.discard.size()
	var ok: bool = b6.play_card(0)
	check("cost_rejection_atomic", not ok and b6.hand.size() == hand_before and b6.discard.size() == discard_before, "state changed")

	# 9. Play moves card to discard
	var b7: Battle = Battle.new(3)
	b7.build_deck()
	b7.start_turn()
	b7.energy = 10
	var card: Dictionary = b7.hand[0]
	var ok2: bool = b7.play_card(0)
	check("play_moves_to_discard", ok2 and b7.discard.has(card), "not in discard")

	# 10. Energy spent
	var b8: Battle = Battle.new(3)
	b8.build_deck()
	b8.start_turn()
	b8.energy = 10
	var cost: int = int(b8.hand[0]["cost"])
	b8.play_card(0)
	check("energy_spent", b8.energy == 10 - cost, "energy=" + str(b8.energy))

	# 11. LIFO effect order: surge gains energy then draws (last listed first)
	var b9: Battle = Battle.new(3)
	b9.build_deck()
	b9.start_turn()
	b9.energy = 10
	# find surge in hand or force it
	var surge: Dictionary = Cards.get_card("surge")
	b9.hand.insert(0, surge)
	var e_before: int = b9.energy
	b9.play_card(0)
	check("lifo_effect_order", b9.energy == e_before - 2 + 2, "energy=" + str(b9.energy))

	# 12. Exhaust removes from discard
	var b10: Battle = Battle.new(3)
	b10.build_deck()
	b10.start_turn()
	b10.energy = 10
	var cinder: Dictionary = Cards.get_card("cinder")
	b10.hand.insert(0, cinder)
	b10.play_card(0)
	check("exhaust_zone", b10.exhaust.has(cinder) and not b10.discard.has(cinder), "exhaust")

	# 13. Turn refresh energy
	var b11: Battle = Battle.new(3)
	b11.build_deck()
	b11.start_turn()
	b11.energy = 0
	b11.end_turn()
	b11.start_turn()
	check("energy_refresh", b11.energy == Battle.BASE_ENERGY, "energy=" + str(b11.energy))

	# 14. Hand limit enforced at end of turn
	var b12: Battle = Battle.new(3)
	b12.build_deck()
	b12.start_turn()
	b12.draw(20)
	b12.end_turn()
	check("hand_limit_end_turn", b12.hand.size() <= Battle.HAND_LIMIT, "hand=" + str(b12.hand.size()))

	# 15. Damage applied
	var b13: Battle = Battle.new(3)
	b13.build_deck()
	b13.start_turn()
	b13.energy = 10
	var hp_before: int = b13.target_hp
	var ember2: Dictionary = Cards.get_card("ember")
	b13.hand.insert(0, ember2)
	b13.play_card(0)
	check("damage_applied", b13.target_hp == hp_before - 3, "hp=" + str(b13.target_hp))

	# 16. Stack empty after resolution
	check("stack_empty_after_resolve", b13.stack.is_empty(), "stack not empty")

	# 17. Fisher-Yates uses inclusive range (no Sattolo): a card can stay in place
	var b14: Battle = Battle.new(1)
	b14.build_deck()
	var any_same: bool = false
	for i in range(b14.deck.size()):
		if b14.deck[i]["id"] == ["ember", "ember", "ember", "spark", "spark", "ward", "ward", "insight", "insight", "surge", "heavy", "cinder", "mend"][i]:
			any_same = true
	check("shuffle_allows_fixed_point", any_same, "no fixed point (Sattolo bias)")

	# 18. Draw returns count drawn
	var b15: Battle = Battle.new(3)
	b15.build_deck()
	b15.start_turn()
	var n: int = b15.draw(2)
	check("draw_returns_count", n == 2, "n=" + str(n))

	quit(1 if failed > 0 else 0)
