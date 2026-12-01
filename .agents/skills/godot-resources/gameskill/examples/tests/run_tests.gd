extends SceneTree

const Lab = preload("res://resource_lab.gd")
const ItemResource = preload("res://item_resource.gd")
const StatsResource = preload("res://stats_resource.gd")
const CreatureResource = preload("res://creature_resource.gd")

var failed: int = 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS %s" % name)
	else:
		failed += 1
		print("FAIL %s: %s" % [name, detail])

func _initialize() -> void:
	_run()

func _run() -> void:
	# 1. Custom resource has exported fields with defaults.
	var item: Resource = ItemResource.new()
	check("item_defaults", item.max_stack == 99 and item.display_name == "Item", "defaults wrong")

	# 2. Save/load round-trip to user:// .tres.
	var tpl: Resource = Lab.make_item(&"gem", "Gem", 10, Color(0.3, 0.7, 1.0))
	var err: Error = Lab.save_config(tpl)
	check("save_ok", err == OK, "save error %d" % err)
	var loaded: Resource = Lab.load_config()
	check("load_roundtrip", loaded != null and loaded.value == 10 and loaded.display_name == "Gem", "roundtrip mismatch")

	# 3. Loaded resource is the same cached instance (CACHE_MODE_REUSE default).
	var loaded2: Resource = Lab.load_config()
	check("cache_reuse", loaded == loaded2, "expected cached instance")

	# 4. CACHE_MODE_IGNORE returns a fresh instance.
	var fresh: Resource = Lab.load_ignoring_cache(Lab.CONFIG_PATH)
	check("cache_ignore_fresh", fresh != null and fresh != loaded, "expected distinct instance")
	check("cache_ignore_values", fresh != null and fresh.value == 10, "values wrong")

	# 5. duplicate(true) isolates the copy from the template (pitfall avoided).
	var copy: Resource = Lab.give_unique_copy(tpl)
	check("duplicate_isolated", copy.value == tpl.value + 5, "copy value wrong")
	check("duplicate_template_untouched", tpl.value == 10, "template mutated by copy")

	# 6. Shared reference pitfall: assigning same resource to two holders.
	var a: Resource = tpl
	var b: Resource = tpl
	b.value = 99
	check("shared_reference_pitfall", a.value == 99, "shared mutation not observed")
	tpl.value = 10  # restore

	# 7. duplicate(true) deep-copies embedded sub-resources.
	var creature: Resource = Lab.make_creature()
	var ccopy: Resource = creature.duplicate(true)
	ccopy.stats.hp = 999
	check("deep_copy_embedded", creature.stats.hp == 20, "embedded stats shared after deep copy")

	# 8. Typed array of resources preserved through save/load.
	var cerr: Error = ResourceSaver.save(creature, Lab.CREATURE_PATH)
	check("creature_save", cerr == OK, "save error %d" % cerr)
	var cloaded: Resource = ResourceLoader.load(Lab.CREATURE_PATH)
	check("typed_array_size", cloaded != null and cloaded.loot.size() == 2, "loot size wrong")
	check("typed_array_elem", cloaded != null and cloaded.loot[0].id == &"fang", "loot elem wrong")

	# 9. resource_local_to_scene gives per-instance copies.
	var local: Resource = ItemResource.new()
	local.resource_local_to_scene = true
	check("local_to_scene_flag", local.resource_local_to_scene == true, "flag not set")

	# 10. ResourceLoader.exists guards missing files (pitfall avoided).
	check("exists_missing", ResourceLoader.exists("user://nope.tres") == false, "should not exist")
	check("load_missing_null", Lab.load_config("user://nope.tres") == null, "should be null")

	# 11. resource_path set after load.
	check("resource_path", loaded != null and loaded.resource_path == Lab.CONFIG_PATH, "path wrong")

	# 12. duplicate(false) shares nested arrays (shallow copy).
	var shallow: Resource = creature.duplicate(false)
	check("shallow_shares_array", shallow.loot == creature.loot, "shallow should share array")

	# 13. StringName id survives round-trip.
	check("stringname_id", loaded != null and loaded.id == &"gem", "id wrong")

	# 14. Stats resource defaults.
	var s: Resource = StatsResource.new()
	check("stats_defaults", s.hp == 10 and s.attack == 3, "stats defaults wrong")

	# 15. Creature type check.
	check("creature_type", creature is CreatureResource, "wrong type")

	quit(1 if failed > 0 else 0)
