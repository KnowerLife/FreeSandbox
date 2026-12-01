# Headless checks for the save-systems example.
# godot --headless --path . -s tests/run_tests.gd
extends SceneTree

const P := "user://test_save.json"
var passed := 0
var failed := 0

func check(name: String, ok: bool, detail := "") -> void:
	if ok:
		passed += 1
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func clean() -> void:
	for suffix in ["", ".bak", ".tmp"]:
		if FileAccess.file_exists(P + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(P + suffix))

func write_raw(path: String, text: String) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(text)
	f.close()

func _initialize() -> void:
	clean()
	var state := {"hp": 7, "pos": Vector2(12.5, -3), "inventory": [{"id": "key", "n": 1}], "flags": {"met_guard": true}, "difficulty": "hard", "seed": 99}
	var data := SaveSystem.capture_state(state)
	check("captured state is plain JSON data", JSON.parse_string(JSON.stringify(data)) is Dictionary)
	check("save is stamped with the schema version", data.version == SaveSystem.SAVE_VERSION)
	check("save_atomic returns OK", SaveSystem.save_atomic(P, data) == OK)
	check("no .tmp left behind", not FileAccess.file_exists(P + ".tmp"))
	var loaded := SaveSystem.load_save(P)
	check("version loads as int, not float", typeof(loaded.version) == TYPE_INT)
	var back := SaveSystem.apply_state(loaded)
	check("round trip restores hp, position and flags", back.hp == 7 and back.pos == Vector2(12.5, -3) and back.flags.met_guard == true)
	check("inventory stays ids + counts", back.inventory[0].id == "key")

	state.hp = 3
	SaveSystem.save_atomic(P, SaveSystem.capture_state(state))
	check("second save keeps the previous one as .bak", FileAccess.file_exists(P + ".bak"))
	write_raw(P, "{\"version\": 3, \"player\": {\"hp\"")   # simulate a truncated write
	var recovered := SaveSystem.load_save(P)
	check("corrupt main save falls back to .bak", not recovered.is_empty() and recovered.player.hp == 7, str(recovered))
	DirAccess.remove_absolute(ProjectSettings.globalize_path(P))
	check("crash between renames: .bak still loads", SaveSystem.load_save(P).player.hp == 7)

	clean()
	write_raw(P, JSON.stringify({"version": 1, "player": {"hp": 5, "pos": [0, 0]}, "inventory": [], "completed_quests": ["intro", "bridge"], "seed": 1}))
	var migrated := SaveSystem.load_save(P)
	check("v1 save migrates to v3", migrated.version == 3)
	check("1->2 turns completed_quests into flags", migrated.flags.has("intro") and migrated.flags.has("bridge") and not migrated.has("completed_quests"))
	check("2->3 adds the default difficulty", migrated.difficulty == "normal")
	write_raw(P, JSON.stringify({"version": 9, "player": {}}))
	check("save from a newer build is refused", SaveSystem.load_save(P).get("error") == "newer")
	clean()
	check("missing save loads as empty", SaveSystem.load_save(P).is_empty())

	var sys := SaveSystem.new()
	var auto := "user://test_autosave.json"
	for i in 150:   # 150 s of play at 1 s steps
		sys.autosave_if_due(1.0, state, auto)
	check("autosave is throttled to once a minute", sys.autosave_count == 3, str(sys.autosave_count))
	check("autosave uses its own file, not a slot", FileAccess.file_exists(auto) and not FileAccess.file_exists(SaveSystem.SLOT_PATH % 0))
	DirAccess.remove_absolute(ProjectSettings.globalize_path(auto))

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
