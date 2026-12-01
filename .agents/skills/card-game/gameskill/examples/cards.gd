extends RefCounted
# Card data + effect interpreter. Effects are data, not per-card code.

const CARD_DB: Dictionary = {
	"ember": {"id": "ember", "name": "Ember", "cost": 1, "type": "attack",
		"effects": [{"op": "damage", "amount": 3}]},
	"spark": {"id": "spark", "name": "Spark", "cost": 0, "type": "attack",
		"effects": [{"op": "damage", "amount": 1}, {"op": "draw", "amount": 1}]},
	"ward": {"id": "ward", "name": "Ward", "cost": 1, "type": "skill",
		"effects": [{"op": "block", "amount": 4}]},
	"insight": {"id": "insight", "name": "Insight", "cost": 1, "type": "skill",
		"effects": [{"op": "draw", "amount": 2}]},
	"surge": {"id": "surge", "name": "Surge", "cost": 2, "type": "skill",
		"effects": [{"op": "gain_energy", "amount": 2}, {"op": "draw", "amount": 1}]},
	"heavy": {"id": "heavy", "name": "Heavy Blow", "cost": 3, "type": "attack",
		"effects": [{"op": "damage", "amount": 8}]},
	"cinder": {"id": "cinder", "name": "Cinder", "cost": 1, "type": "attack",
		"effects": [{"op": "damage", "amount": 2}, {"op": "exhaust_self"}]},
	"mend": {"id": "mend", "name": "Mend", "cost": 1, "type": "skill",
		"effects": [{"op": "heal", "amount": 3}]},
}

# Each copy in a deck is its own instance (a deep copy with a uid), so two
# copies of the same card never share state and a card sits in one zone only.
static func get_card(id: String, uid: int = -1) -> Dictionary:
	var card: Dictionary = (CARD_DB[id] as Dictionary).duplicate(true)
	card["uid"] = uid
	return card

# Apply one effect op to a context dict {target_hp, block, energy, owner}.
static func apply_op(fx: Dictionary, ctx: Dictionary) -> void:
	var op: String = fx["op"]
	var amount: int = int(fx.get("amount", 0))
	match op:
		"damage":
			ctx["target_hp"] = int(ctx["target_hp"]) - amount
		"heal":
			ctx["target_hp"] = int(ctx["target_hp"]) + amount
		"block":
			ctx["block"] = int(ctx["block"]) + amount
		"gain_energy":
			ctx["energy"] = int(ctx["energy"]) + amount
		"draw":
			ctx["draw_pending"] = int(ctx.get("draw_pending", 0)) + amount
		"exhaust_self":
			ctx["exhaust_self"] = true
		_:
			push_warning("unknown op: " + op)
