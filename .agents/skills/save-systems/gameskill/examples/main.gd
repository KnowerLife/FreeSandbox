# Shows the three slots and the autosave. S saves slot 0, L loads it.
extends Node2D

var state := {"hp": 10, "pos": Vector2(64, 96), "inventory": [{"id": "potion", "n": 2}], "flags": {}, "difficulty": "normal", "seed": 42}
@onready var info: Label = $Info

func _ready() -> void:
	refresh()

func refresh() -> void:
	var lines := PackedStringArray(["Save slots (user://):"])
	for slot in 3:
		var data := SaveSystem.load_save(SaveSystem.SLOT_PATH % slot)
		if data.is_empty():
			lines.append("  slot %d: empty" % slot)
		else:
			lines.append("  slot %d: v%d  hp %d  flags %s  difficulty %s" % [slot, data.version, data.player.hp, JSON.stringify(data.flags), data.difficulty])
	var auto := SaveSystem.load_save(SaveSystem.AUTOSAVE_PATH)
	lines.append("  autosave: %s" % ("empty" if auto.is_empty() else "hp %d" % auto.player.hp))
	info.text = "\n".join(lines)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed:
		if event.physical_keycode == KEY_S:
			SaveSystem.save_atomic(SaveSystem.SLOT_PATH % 0, SaveSystem.capture_state(state))
		elif event.physical_keycode == KEY_L:
			var data := SaveSystem.load_save(SaveSystem.SLOT_PATH % 0)
			if not data.is_empty() and not data.has("error"):
				state = SaveSystem.apply_state(data)
		refresh()
