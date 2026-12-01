# Patterns 1-4 from SKILL.md: plain-data state, atomic write with .bak,
# versioned load with migrations, slots and a throttled autosave.
class_name SaveSystem
extends RefCounted

const SAVE_VERSION := 3
const SLOT_PATH := "user://save_%d.json"
const AUTOSAVE_PATH := "user://autosave.json"
const AUTOSAVE_EVERY := 60.0

var autosave_count := 0
var _autosave_cooldown := 0.0

## Plain data only: ids and numbers, never nodes.
static func capture_state(state: Dictionary) -> Dictionary:
	return {
		"version": SAVE_VERSION,
		"player": {"hp": state.hp, "pos": [state.pos.x, state.pos.y]},
		"inventory": state.inventory.duplicate(),
		"flags": state.flags.duplicate(),
		"difficulty": state.difficulty,
		"seed": state.seed,
	}

static func apply_state(data: Dictionary) -> Dictionary:
	return {
		"hp": int(data.player.hp),
		"pos": Vector2(data.player.pos[0], data.player.pos[1]),
		"inventory": data.inventory,
		"flags": data.flags,
		"difficulty": data.difficulty,
		"seed": int(data.seed),
	}

static func save_atomic(path: String, data: Dictionary) -> Error:
	var tmp := path + ".tmp"
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return FileAccess.get_open_error()
	if not f.store_string(JSON.stringify(data)):
		return ERR_FILE_CANT_WRITE
	f.close()
	if FileAccess.file_exists(path):
		DirAccess.rename_absolute(path, path + ".bak")
	return DirAccess.rename_absolute(tmp, path)

## Returns {} when nothing loadable; {"error": "newer"} for a newer build's save.
static func load_save(path: String) -> Dictionary:
	for p in [path, path + ".bak"]:
		if FileAccess.file_exists(p):
			var data = JSON.parse_string(FileAccess.get_file_as_string(p))
			if data is Dictionary and data.has("version"):
				data["version"] = int(data["version"])
				return migrate(data)
	return {}

static func migrate(data: Dictionary) -> Dictionary:
	var v := int(data.get("version", 1))
	if v > SAVE_VERSION:
		return {"error": "newer", "version": v}
	while v < SAVE_VERSION:
		data = _migration(v).call(data)
		v += 1
		data["version"] = v
	return data

static func _migrate_1_to_2(d: Dictionary) -> Dictionary:
	var flags := {}
	for quest in d.get("completed_quests", []):
		flags[quest] = true
	d.erase("completed_quests")
	d["flags"] = flags
	return d

static func _migrate_2_to_3(d: Dictionary) -> Dictionary:
	if not d.has("difficulty"):
		d["difficulty"] = "normal"
	return d

## Migrations in order, v -> v+1. Each is a pure function on the data.
static func _migration(from_version: int) -> Callable:
	return {1: _migrate_1_to_2, 2: _migrate_2_to_3}[from_version]

func autosave_if_due(dt: float, state: Dictionary, path := AUTOSAVE_PATH) -> void:
	_autosave_cooldown -= dt
	if _autosave_cooldown <= 0.0:
		save_atomic(path, capture_state(state))
		autosave_count += 1
		_autosave_cooldown = AUTOSAVE_EVERY
