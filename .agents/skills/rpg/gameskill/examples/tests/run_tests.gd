extends SceneTree

const Stats = preload("res://stats.gd")
const Combat = preload("res://combat.gd")
const Inventory = preload("res://inventory.gd")
const Quests = preload("res://quests.gd")
const Dialogue = preload("res://dialogue.gd")
const SaveSystem = preload("res://save_system.gd")

var failed: int = 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func _initialize() -> void:
	_run()

func _run() -> void:
	# XP curve
	check("xp_curve_quadratic", Stats.xp_to_next(1) == 100 and Stats.xp_to_next(2) == 400 and Stats.xp_to_next(3) == 900, "curve mismatch")
	var s: RefCounted = Stats.new()
	var gained: int = s.gain_xp(250)
	check("level_up_once", s.level == 2 and s.xp == 150 and gained == 1, "level=%d xp=%d" % [s.level, s.xp])
	check("level_up_gains", int(s.base["STR"]) == 12 and int(s.base["VIT"]) == 12, "base not granted")

	# Derived stats
	var d: Dictionary = s.derive()
	check("derive_max_hp", int(d["max_hp"]) == 20 + 12 * 8, "max_hp=%d" % int(d["max_hp"]))
	check("derive_attack", int(d["attack"]) == 24, "attack=%d" % int(d["attack"]))
	check("crit_capped", float(d["crit"]) <= 0.50, "crit over cap")

	# Modifiers: flat then percent, summed percents
	var s2: RefCounted = Stats.new()
	s2.add_modifier("a", "STR", "flat", 3.0)
	s2.add_modifier("b", "STR", "percent", 0.2)
	s2.add_modifier("c", "STR", "percent", 0.3)
	# (10 + 3) * (1 + 0.5) = 19.5
	check("modifier_order_flat_then_percent", absf(s2.effective("STR") - 19.5) < 0.001, "eff=%f" % s2.effective("STR"))
	s2.remove_modifiers_from("a")
	check("modifier_removal", absf(s2.effective("STR") - 15.0) < 0.001, "eff=%f" % s2.effective("STR"))
	check("base_untouched_by_mods", int(s2.base["STR"]) == 10, "base mutated")

	# Inventory + equipment
	var inv: RefCounted = Inventory.new()
	inv.add("herb", 5)
	inv.add("herb", 200)
	check("stacking_capped", inv.count("herb") == 99, "count=%d" % inv.count("herb"))
	var s3: RefCounted = Stats.new()
	inv.add("iron_sword")
	inv.equip("iron_sword", s3)
	check("equip_applies_mod", absf(s3.effective("STR") - 13.0) < 0.001, "eff=%f" % s3.effective("STR"))
	inv.unequip("weapon", s3)
	check("unequip_removes_mod", absf(s3.effective("STR") - 10.0) < 0.001, "eff=%f" % s3.effective("STR"))

	# Quests
	var q: RefCounted = Quests.new()
	q.start("gather_herbs")
	check("quest_active", String(q.state["gather_herbs"]) == "active", "not active")
	q.on_event("pickup", "herb")
	q.on_event("pickup", "herb")
	check("quest_partial", String(q.state["gather_herbs"]) == "active", "completed early")
	q.on_event("pickup", "herb")
	check("quest_complete", String(q.state["gather_herbs"]) == "complete", "not complete")
	var rewards: Dictionary = q.turn_in("gather_herbs")
	check("quest_turn_in", String(q.state["gather_herbs"]) == "turned_in" and int(rewards["xp"]) == 150, "turn-in failed")

	# Dialogue
	var dlg: RefCounted = Dialogue.new()
	var next: String = dlg.choose("start", 0)
	check("dialogue_branch", next == "accept" and dlg.has_flag("accepted_herbs"), "branch/flag failed")

	# Combat
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = 42
	var dmg: int = Combat.damage(100.0, 100.0, rng, false)
	check("damage_ratio_mitigation", dmg >= 45 and dmg <= 55, "dmg=%d" % dmg)
	var dmg2: int = Combat.damage(100.0, 100.0, rng, true)
	check("damage_crit", dmg2 >= 67 and dmg2 <= 82, "dmg=%d" % dmg2)
	check("damage_floor", Combat.damage(1.0, 100000.0, rng, false) >= 1, "no floor")

	# Save/load round trip with version
	var s4: RefCounted = Stats.new()
	var inv4: RefCounted = Inventory.new()
	var q4: RefCounted = Quests.new()
	s4.gain_xp(120)
	inv4.add("herb", 2)
	q4.start("gather_herbs")
	q4.on_event("pickup", "herb")
	var data: Dictionary = SaveSystem.save(s4, inv4, q4, {"met_elder": true})
	var text: String = SaveSystem.to_json(data)
	var parsed: Dictionary = SaveSystem.from_json(text)
	check("save_has_version", int(parsed.get("version", 0)) == 1, "no version")
	var s5: RefCounted = Stats.new()
	var inv5: RefCounted = Inventory.new()
	var q5: RefCounted = Quests.new()
	var flags: Dictionary = SaveSystem.load_into(parsed, s5, inv5, q5)
	check("save_roundtrip_stats", s5.level == s4.level and s5.xp == s4.xp, "stats mismatch")
	check("save_roundtrip_quest_progress", int(q5.progress["gather_herbs"]["herbs"]) == 1, "quest progress lost")
	check("save_roundtrip_flags", bool(flags.get("met_elder", false)), "flags lost")
	check("save_rejects_bad_version", SaveSystem.load_into({"version": 99}, s5, inv5, q5).is_empty(), "accepted bad version")

	quit(1 if failed > 0 else 0)
