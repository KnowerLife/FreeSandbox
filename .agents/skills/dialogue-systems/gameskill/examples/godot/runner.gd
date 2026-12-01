extends RefCounted
## Dialogue runner for Lantern Keep, ported from the Python reference.

signal line_shown(speaker: String, text: String)
signal choices_shown(choices: Array)
signal continue_shown
signal closed

var vars: Dictionary = {}
var graph: Dictionary = {}
var strings: Dictionary = {}
var _current_node: String = ""
var _pending_next: String = ""


func load_graph(path: String) -> void:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_error("Cannot open graph: %s" % path)
		return
	graph = JSON.parse_string(f.get_as_text())
	f.close()
	vars = graph.get("vars", {}).duplicate(true)


func set_strings(table: Dictionary) -> void:
	strings = table


func localize(key: String) -> String:
	if strings.has(key):
		return strings[key]
	return "<MISSING:%s>" % key


# Conditions use Godot's Expression class with the variable store as inputs and
# no base instance. That is fine for dialogue files you ship yourself; it is not
# a sandbox, so do not run expressions from untrusted (e.g. modded) files.
func eval_cond(expr: String) -> bool:
	if expr == null or expr.strip_edges() == "":
		return true
	var parsed := Expression.new()
	var err := parsed.parse(expr, PackedStringArray(vars.keys()))
	if err != OK:
		push_error("Condition parse error: %s (%s)" % [expr, parsed.get_error_text()])
		return false
	var value = parsed.execute(vars.values(), null, false)
	if parsed.has_execute_failed():
		push_error("Condition execute error: %s (%s)" % [expr, parsed.get_error_text()])
		return false
	return bool(value)


func eval_value(expr: String):
	if expr == null or expr.strip_edges() == "":
		return null
	var parsed := Expression.new()
	var err := parsed.parse(expr, PackedStringArray(vars.keys()))
	if err != OK:
		push_error("Value parse error: %s (%s)" % [expr, parsed.get_error_text()])
		return null
	var value = parsed.execute(vars.values(), null, false)
	if parsed.has_execute_failed():
		push_error("Value execute error: %s (%s)" % [expr, parsed.get_error_text()])
		return null
	return value


func apply_set(sets: Dictionary) -> void:
	var snapshot := vars.duplicate(true)
	for key in sets:
		var raw = sets[key]
		if raw is String:
			snapshot[key] = eval_value(raw)
		else:
			snapshot[key] = raw
	vars = snapshot


func start() -> void:
	if not graph.has("start"):
		push_error("Graph has no start node")
		closed.emit()
		return
	_goto(graph["start"])


func _goto(node_id: String) -> void:
	if not graph.get("nodes", {}).has(node_id):
		push_error("Missing node: %s" % node_id)
		closed.emit()
		return
	_current_node = node_id
	var node: Dictionary = graph["nodes"][node_id]
	if node.has("set"):
		apply_set(node["set"])
	if node.has("line"):
		var speaker: String = node.get("speaker", "")
		line_shown.emit(speaker, localize(node["line"]))
	if node.get("end", false):
		closed.emit()
		return
	if node.has("choices"):
		var available: Array = []
		for choice in node["choices"]:
			if choice.has("if") and not eval_cond(choice["if"]):
				continue
			available.append(choice)
		if available.is_empty():
			push_error("Node %s has no available choices" % node_id)
			closed.emit()
			return
		choices_shown.emit(available)
		return
	if node.has("next"):
		_pending_next = node["next"]
		continue_shown.emit()
		return
	push_error("Node %s has no choices, next, or end" % node_id)
	closed.emit()


func choose(choice: Dictionary) -> void:
	if choice.has("set"):
		apply_set(choice["set"])
	if choice.has("to"):
		_goto(choice["to"])
	else:
		closed.emit()


func continue_() -> void:
	if _pending_next == "":
		push_error("No pending next node")
		closed.emit()
		return
	var target := _pending_next
	_pending_next = ""
	_goto(target)
