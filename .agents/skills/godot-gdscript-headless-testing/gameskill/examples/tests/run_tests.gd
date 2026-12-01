# GameSkill checks: launch every runner the way CI would (a child process with
# --headless and a timeout) and check exit codes and output.
#   godot --headless --path . -s tests/run_tests.gd
extends SceneTree

var passed := 0
var failed := 0
var project := ""

func check(name: String, ok: bool, detail := "") -> void:
	if ok:
		passed += 1
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

## Runs `timeout <secs> godot --headless --path <dir> --script <runner> [-- args]`
## and returns [exit_code, output]. stderr is read too (read_stderr = true).
func run(runner: String, secs := 60, dir := "", extra: PackedStringArray = []) -> Array:
	var args := PackedStringArray([str(secs), OS.get_executable_path(), "--headless", "--path", dir if dir != "" else project, "--script", runner])
	if extra.size() > 0:
		args.append("--")
		args.append_array(extra)
	var out: Array = []
	var code := OS.execute("timeout", args, out, true)
	return [code, "\n".join(out)]

func _initialize() -> void:
	project = ProjectSettings.globalize_path("res://").rstrip("/")
	var ver: Array = []
	OS.execute(OS.get_executable_path(), ["--headless", "--version"], ver, true)
	check("godot --headless --version prints a version", "\n".join(ver).contains("4.7"), "\n".join(ver).strip_edges())

	var r := run("res://runners/pass_runner.gd")
	check("passing runner exits 0", r[0] == 0, "exit %d" % r[0])
	check("passing runner prints Results: 5 passed, 0 failed", (r[1] as String).contains("Results: 5 passed, 0 failed"), r[1])

	r = run("res://runners/fail_runner.gd")
	check("failing runner exits 1", r[0] == 1, "exit %d" % r[0])
	check("failure is reported with its label on stderr", (r[1] as String).contains("FAIL deliberately wrong"), r[1])
	check("tests after a failure still run", (r[1] as String).contains("Results: 1 passed, 1 failed"), r[1])

	r = run("res://runners/runtime_error_runner.gd")
	check("runtime error in a test is counted as a failure (-> bool guard)", r[0] == 1 and (r[1] as String).contains("FAIL test_null_call: did not finish"), "exit %d" % r[0])
	r = run("res://runners/runtime_error_runner.gd", 60, "", ["--unguarded"])
	check("without the guard the same run exits 0 (the pitfall is real)", r[0] == 0 and (r[1] as String).contains("SCRIPT ERROR"), "exit %d" % r[0])

	r = run("res://runners/async_runner.gd")
	check("async runner (frame + timer) exits 0", r[0] == 0 and (r[1] as String).contains("Results: 2 passed, 0 failed"), "exit %d %s" % [r[0], r[1]])

	r = run("res://runners/bare_assert_runner.gd", 8)
	check("bare assert() in _initialize never reaches quit: killed by the timeout (124)", r[0] == 124 and not (r[1] as String).contains("reached quit"), "exit %d" % r[0])

	r = run(ProjectSettings.globalize_path("res://runners/pass_runner.gd"))
	check("--script also accepts an absolute path", r[0] == 0, "exit %d" % r[0])

	# Fresh checkout: copy the project without .godot/, run before and after --import.
	var fresh := OS.get_cache_dir().path_join("gs-headless-fresh-%d" % Time.get_ticks_usec())
	DirAccess.make_dir_recursive_absolute(fresh.path_join("runners"))
	for f: String in ["project.godot", "combo.gd", "runners/class_name_runner.gd"]:
		DirAccess.copy_absolute(project.path_join(f), fresh.path_join(f))
	r = run("res://runners/class_name_runner.gd", 30, fresh)
	check("fresh checkout without --import: class_name runner fails (non-zero)", r[0] != 0, "exit %d" % r[0])
	var imp: Array = []
	var icode := OS.execute("timeout", ["120", OS.get_executable_path(), "--headless", "--path", fresh, "--import"], imp, true)
	check("--import on the fresh checkout exits 0", icode == 0, "exit %d" % icode)
	r = run("res://runners/class_name_runner.gd", 30, fresh)
	check("after --import the class_name runner passes", r[0] == 0 and (r[1] as String).contains("Results: 1 passed, 0 failed"), "exit %d %s" % [r[0], r[1]])
	OS.execute("rm", ["-rf", fresh])

	print("DONE passed=%d failed=%d" % [passed, failed])
	quit(1 if failed > 0 else 0)
