extends SceneTree
## Headless tests for the Godot dialogue runner.

var runner: RefCounted
var log: Array = []
var last_choices: Array = []
var last_was_continue: bool = false
var closed_seen: bool = false
var failures: Array = []


func _initialize() -> void:
	_run()


func _run() -> void:
	runner = load("res://runner.gd").new()
	runner.line_shown.connect(_on_line)
	runner.choices_shown.connect(_on_choices)
	runner.continue_shown.connect(_on_continue)
	runner.closed.connect(_on_closed)

	var base := ProjectSettings.globalize_path("res://")
	runner.load_graph(base.path_join("../dialogue/ferry.json"))
	var f := FileAccess.open(base.path_join("../dialogue/strings.en.json"), FileAccess.READ)
	if f != null:
		runner.set_strings(JSON.parse_string(f.get_as_text()))
		f.close()

	_check("eval_cond gold >= 40 with gold 60", runner.eval_cond("gold >= 40") == true)

	runner.vars["gold"] = 10
	runner.start()
	_check("OPT_PAY hidden when gold 10", not _choice_texts(last_choices).has("OPT_PAY"))

	runner.vars["gold"] = 60
	runner.vars["oren_trust"] = 0
	runner.vars["crossed"] = false
	runner.vars["met_oren"] = false
	log.clear()
	last_choices = []
	last_was_continue = false
	closed_seen = false
	runner.start()
	_play(["OPT_ASK_RIVER", "OPT_ASK_RIVER", "OPT_PAY", "OPT_THANK"])

	_check("gold == 20", int(runner.vars["gold"]) == 20)
	_check("oren_trust == 2", int(runner.vars["oren_trust"]) == 2)
	_check("crossed true", bool(runner.vars["crossed"]) == true)
	_check("closed emitted", closed_seen)
	var greet_count := 0
	for entry in log:
		if entry[0] == "line" and entry[2] == "Hail, traveler. The river runs high tonight. Cross with me, if you've the coin or the need.":
			greet_count += 1
	_check("greet line shown 3 times", greet_count == 3)

	var transcript: Array = []
	for entry in log:
		if entry[0] == "line":
			transcript.append({"speaker": entry[1], "text": entry[2]})
	print("TRANSCRIPT " + JSON.stringify(transcript))

	print("RESULT %d/%d" % [n_pass, n_pass + failures.size()])
	quit(0 if failures.is_empty() else 1)


func _play(picks: Array) -> void:
	var steps := 0
	while not closed_seen and steps < 100:
		steps += 1
		if last_was_continue:
			last_was_continue = false
			runner.continue_()
			continue
		if not last_choices.is_empty():
			if picks.is_empty():
				_fail("no picks left; shown: " + str(_choice_texts(last_choices)))
				return
			var key: String = picks.pop_front()
			var found: Dictionary = {}
			for choice in last_choices:
				if choice["text"] == key:
					found = choice
					break
			if found.is_empty():
				_fail("pick %s not among %s" % [key, str(_choice_texts(last_choices))])
				return
			last_choices = []
			runner.choose(found)
			continue
		_fail("stalled")
		return
	if not closed_seen:
		_fail("did not close within 100 steps")


func _choice_texts(choices: Array) -> Array:
	var out: Array = []
	for choice in choices:
		out.append(choice["text"])
	return out


func _on_line(speaker: String, text: String) -> void:
	log.append(["line", speaker, text])
	last_choices = []
	last_was_continue = false


func _on_choices(choices: Array) -> void:
	last_choices = choices
	last_was_continue = false
	log.append(["choices", _choice_texts(choices)])


func _on_continue() -> void:
	last_was_continue = true
	last_choices = []
	log.append(["continue"])


func _on_closed() -> void:
	closed_seen = true
	log.append(["close"])


var n_pass := 0

func _check(name: String, condition: bool) -> void:
	if condition:
		n_pass += 1
		print("PASS " + name)
	else:
		_fail(name)


func _fail(name: String) -> void:
	failures.append(name)
	print("FAIL " + name)
