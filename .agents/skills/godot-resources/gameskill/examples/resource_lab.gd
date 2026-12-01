extends RefCounted
# Reusable helpers demonstrating the skill's core patterns.

const ItemResource = preload("res://item_resource.gd")
const StatsResource = preload("res://stats_resource.gd")
const CreatureResource = preload("res://creature_resource.gd")

const CONFIG_PATH := "user://config.tres"
const CREATURE_PATH := "user://creature.tres"


static func make_item(id: StringName, name: String, value: int, tint: Color) -> Resource:
	var item: Resource = ItemResource.new()
	item.id = id
	item.display_name = name
	item.value = value
	item.tint = tint
	return item


static func give_unique_copy(template: Resource) -> Resource:
	# Deep copy so mutating the copy won't touch the template .tres.
	var copy: Resource = template.duplicate(true)
	copy.value += 5
	return copy


static func save_config(cfg: Resource, path: String = CONFIG_PATH) -> Error:
	return ResourceSaver.save(cfg, path)


static func load_config(path: String = CONFIG_PATH) -> Resource:
	if ResourceLoader.exists(path):
		return ResourceLoader.load(path)
	return null


static func load_ignoring_cache(path: String) -> Resource:
	# CACHE_MODE_IGNORE forces a fresh read from disk.
	return ResourceLoader.load(path, "", ResourceLoader.CACHE_MODE_IGNORE)


static func make_creature() -> Resource:
	var stats: Resource = StatsResource.new()
	stats.hp = 20
	stats.attack = 4
	var loot: Array[Resource] = []
	loot.append(make_item(&"fang", "Fang", 3, Color(0.9, 0.9, 0.7)))
	loot.append(make_item(&"hide", "Hide", 2, Color(0.6, 0.4, 0.2)))
	var c: Resource = CreatureResource.new()
	c.id = &"gloomling"
	c.display_name = "Gloomling"
	c.stats = stats
	c.loot = loot
	return c
