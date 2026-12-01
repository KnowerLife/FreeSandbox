extends RefCounted
# Versioned save: character, inventory, quests, flags.

const VERSION: int = 1

static func save(stats: RefCounted, inv: RefCounted, quests: RefCounted, flags: Dictionary) -> Dictionary:
	return {
		"version": VERSION,
		"level": stats.level,
		"xp": stats.xp,
		"base": stats.base.duplicate(true),
		"inventory": inv.slots.duplicate(true),
		"equipped": inv.equipped.duplicate(true),
		"quest_state": quests.state.duplicate(true),
		"quest_progress": quests.progress.duplicate(true),
		"flags": flags.duplicate(true),
	}

static func to_json(data: Dictionary) -> String:
	return JSON.stringify(data)

static func from_json(text: String) -> Dictionary:
	var parsed: Variant = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		return {}
	return parsed

static func load_into(data: Dictionary, stats: RefCounted, inv: RefCounted, quests: RefCounted) -> Dictionary:
	if int(data.get("version", 0)) != VERSION:
		return {}
	stats.level = int(data["level"])
	stats.xp = int(data["xp"])
	stats.base = data["base"]
	inv.slots = data["inventory"]
	inv.equipped = data["equipped"]
	quests.state = data["quest_state"]
	quests.progress = data["quest_progress"]
	return data.get("flags", {})
