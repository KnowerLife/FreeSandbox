extends SceneTree

const Survival = preload("res://survival.gd")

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
	# Inventory stack limits
	var g = Survival.new()
	g.add("wood", 25)
	check("stack limit caps one slot at 20", g.slots[0] != null and int(g.slots[0]["count"]) == 20 and g.count("wood") == 25, "slot0=%s total=%d" % [str(g.slots[0]), g.count("wood")])
	check("overflow spills to next slot", g.slots[1] != null and int(g.slots[1]["count"]) == 5, "slot1=%s" % str(g.slots[1]))

	# Slot capacity
	var g2 = Survival.new()
	g2.add("stone_axe", 1)
	g2.add("stone_pick", 1)
	g2.add("iron_pick", 1)
	g2.add("wall", 10)
	g2.add("wood", 20)
	g2.add("stone", 20)
	g2.add("iron_ore", 20)
	g2.add("plank", 20)
	var leftover: int = g2.add("wood", 5)
	check("full inventory rejects overflow", leftover == 5, "leftover=%d" % leftover)

	# Tech gating
	var g3 = Survival.new()
	g3.add("wood", 10)
	g3.add("stone", 10)
	check("craft blocked without tech", not g3.craft("stone_axe", ""), "should fail")
	check("unlock basic_tools", g3.unlock("basic_tools"), "unlock failed")
	check("craft allowed after tech", g3.craft("stone_axe", ""), "craft failed")
	check("inputs consumed", g3.count("wood") == 7 and g3.count("stone") == 8, "w=%d s=%d" % [g3.count("wood"), g3.count("stone")])
	check("output granted", g3.count("stone_axe") == 1, "axe=%d" % g3.count("stone_axe"))

	# Tech prerequisites
	var g4 = Survival.new()
	check("cannot unlock workbench without basic_tools", not g4.unlock("workbench"), "should fail")
	g4.unlock("basic_tools")
	check("workbench unlocks after prereq", g4.unlock("workbench"), "should succeed")

	# Station gating
	var g5 = Survival.new()
	g5.unlock("basic_tools")
	g5.unlock("workbench")
	g5.unlock("metalworking")
	g5.add("plank", 4)
	g5.add("iron_ore", 4)
	check("station required for iron_pick", not g5.craft("iron_pick", ""), "should fail without station")
	check("station craft succeeds", g5.craft("iron_pick", "workbench"), "should succeed")

	# Atomic crafting: full inventory must not consume inputs
	var g6 = Survival.new()
	g6.unlock("basic_tools")
	g6.add("wood", 20)
	g6.add("stone", 20)
	# Fill remaining slots with non-stackable items
	g6.add("stone_axe", 1)
	g6.add("stone_pick", 1)
	g6.add("iron_pick", 1)
	g6.add("wall", 10)
	g6.add("plank", 20)
	g6.add("iron_ore", 20)
	var before_wood: int = g6.count("wood")
	var before_stone: int = g6.count("stone")
	var ok: bool = g6.craft("stone_axe", "")
	check("atomic craft refuses when no room", not ok, "should fail")
	check("atomic craft keeps inputs", g6.count("wood") == before_wood and g6.count("stone") == before_stone, "inputs changed")

	# Gathering tool tier + respawn
	var g7 = Survival.new()
	g7.init_nodes(["tree", "rock", "ore"])
	check("fists cannot mine rock", g7.harvest("rock", 0) == "tool", "should be tool-gated")
	var r1: String = g7.harvest("tree", 0)
	var r2: String = g7.harvest("tree", 0)
	var r3: String = g7.harvest("tree", 0)
	check("tree harvests with fists", r1 == "" and r2 == "" and r3 == "", "results %s %s %s" % [r1, r2, r3])
	check("tree drops wood", g7.count("wood") == 2, "wood=%d" % g7.count("wood"))
	check("depleted node blocks harvest", g7.harvest("tree", 0) == "depleted", "should be depleted")
	g7.tick_nodes(4.0)
	check("node respawns after timer", g7.harvest("tree", 0) == "", "should harvest again")

	# Needs: dt-scaled decay
	var g8 = Survival.new()
	g8.update_needs(60.0, 0.5)
	check("hunger decays scaled by dt", absf(g8.hunger - 0.4) < 0.01, "hunger=%f" % g8.hunger)
	check("thirst decays faster than hunger", g8.thirst < g8.hunger, "t=%f h=%f" % [g8.thirst, g8.hunger])

	# Needs: graded damage at zero, not instant death
	var g9 = Survival.new()
	g9.hunger = 0.0
	g9.thirst = 0.0
	g9.update_needs(1.0, 0.5)
	check("zero needs deal damage over time", g9.hp < 100.0 and g9.hp > 0.0, "hp=%f" % g9.hp)

	# Base building: overlap rejection + cost
	var g10 = Survival.new()
	g10.add("wall", 2)
	check("place wall on empty cell", g10.place(Vector2i(0, 0), "wall"), "should place")
	check("overlap rejected", not g10.place(Vector2i(0, 0), "wall"), "should reject overlap")
	check("out of bounds rejected", not g10.place(Vector2i(99, 99), "wall"), "should reject OOB")
	check("cost consumed on place", g10.count("wall") == 1, "wall=%d" % g10.count("wall"))

	print("DONE failed=", failed)
	quit(1 if failed > 0 else 0)
