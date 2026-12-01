extends RefCounted

# Minimal VN script engine: nodes are Dictionaries with "kind".
# kinds: line, choice, jump, set, if, label, end

var nodes: Array = []
var labels: Dictionary = {}
var pc: int = 0
var vars: Dictionary = {}
var seen: Dictionary = {}          # line id -> true
var backlog: Array = []            # [{speaker,text}]
var backlog_cap: int = 200
var history: Array = []            # rollback snapshots
var history_cap: int = 50

var _revealed: bool = false
var _reveal_chars: int = 0
var _current_line: Dictionary = {}

func load_script(script: Array) -> void:
	nodes = script
	labels.clear()
	for i in nodes.size():
		var n: Dictionary = nodes[i]
		if String(n.get("kind", "")) == "label":
			labels[String(n.get("name", ""))] = i

func start() -> void:
	pc = 0
	vars = {"affection": 0}
	seen = {}
	backlog = []
	history = []
	_revealed = false
	_reveal_chars = 0
	_current_line = {}
	_step()

func _snapshot() -> Dictionary:
	return {"pc": pc, "vars": vars.duplicate(true), "seen": seen.duplicate(true), "backlog": backlog.duplicate(true)}

func _push_history() -> void:
	history.append(_snapshot())
	if history.size() > history_cap:
		history.pop_front()

func rollback() -> bool:
	if history.is_empty():
		return false
	var s: Dictionary = history.pop_back()
	pc = int(s["pc"])
	vars = (s["vars"] as Dictionary).duplicate(true)
	seen = (s["seen"] as Dictionary).duplicate(true)
	backlog = (s["backlog"] as Array).duplicate(true)
	_revealed = false
	_reveal_chars = 0
	_current_line = {}
	_step()
	return true

# Walk forward until we land on a line or choice.
func _step() -> void:
	var guard: int = 0
	while pc < nodes.size() and guard < 1000:
		guard += 1
		var n: Dictionary = nodes[pc]
		var kind: String = String(n.get("kind", ""))
		match kind:
			"label":
				pc += 1
			"set":
				var key: String = String(n.get("var", ""))
				var op: String = String(n.get("op", "="))
				var val: int = int(n.get("value", 0))
				var cur: int = int(vars.get(key, 0))
				if op == "+":
					vars[key] = cur + val
				elif op == "-":
					vars[key] = cur - val
				else:
					vars[key] = val
				pc += 1
			"jump":
				var tgt: String = String(n.get("target", ""))
				if labels.has(tgt):
					pc = int(labels[tgt])
				else:
					pc += 1
			"if":
				var cond: Dictionary = n.get("cond", {})
				if _eval(cond):
					var tgt2: String = String(n.get("target", ""))
					if labels.has(tgt2):
						pc = int(labels[tgt2])
					else:
						pc += 1
				else:
					pc += 1
			"line":
				_current_line = n
				_revealed = false
				_reveal_chars = 0
				return
			"choice":
				_current_line = n
				_revealed = true
				return
			"end":
				_current_line = n
				_revealed = true
				return
			_:
				pc += 1
	_current_line = {"kind": "end"}

func _eval(cond: Dictionary) -> bool:
	var key: String = String(cond.get("var", ""))
	var op: String = String(cond.get("op", ">="))
	var val: int = int(cond.get("value", 0))
	var cur: int = int(vars.get(key, 0))
	match op:
		">=": return cur >= val
		">": return cur > val
		"<=": return cur <= val
		"<": return cur < val
		"==": return cur == val
		"!=": return cur != val
	return false

func current_kind() -> String:
	return String(_current_line.get("kind", "end"))

func current_speaker() -> String:
	return String(_current_line.get("speaker", ""))

func current_text() -> String:
	return String(_current_line.get("text", ""))

func visible_text() -> String:
	if _revealed:
		return current_text()
	var t: String = current_text()
	return t.substr(0, mini(_reveal_chars, t.length()))

func is_choice() -> bool:
	return current_kind() == "choice"

func is_end() -> bool:
	return current_kind() == "end"

func visible_choices() -> Array:
	var out: Array = []
	if not is_choice():
		return out
	var opts: Array = _current_line.get("options", [])
	for o in opts:
		var od: Dictionary = o
		var cond: Dictionary = od.get("cond", {})
		if cond.is_empty() or _eval(cond):
			out.append(od)
	return out

# Reveal a few chars per call (typewriter). Returns true when fully revealed.
func tick_reveal(chars: int) -> bool:
	if _revealed:
		return true
	_reveal_chars += chars
	if _reveal_chars >= current_text().length():
		_revealed = true
		_commit_line()
	return _revealed

func _commit_line() -> void:
	if current_kind() != "line":
		return
	var id: String = String(_current_line.get("id", ""))
	if id != "":
		seen[id] = true
	backlog.append({"speaker": current_speaker(), "text": current_text()})
	if backlog.size() > backlog_cap:
		backlog.pop_front()

# Advance: first press completes reveal, second moves on.
func advance() -> void:
	if is_choice() or is_end():
		return
	if not _revealed:
		_revealed = true
		_commit_line()
		return
	_push_history()
	pc += 1
	_step()

func choose(index: int) -> void:
	if not is_choice():
		return
	var opts: Array = visible_choices()
	if index < 0 or index >= opts.size():
		return
	var o: Dictionary = opts[index]
	_push_history()
	var set_key: String = String(o.get("set", ""))
	if set_key != "":
		vars[set_key] = int(vars.get(set_key, 0)) + int(o.get("add", 1))
	var tgt: String = String(o.get("target", ""))
	if labels.has(tgt):
		pc = int(labels[tgt])
	else:
		pc += 1
	_step()

# Skip only seen lines; stops at unseen or choice.
func skip_read() -> int:
	var skipped: int = 0
	while current_kind() == "line":
		var id: String = String(_current_line.get("id", ""))
		if id == "" or not seen.has(id):
			break
		_push_history()
		pc += 1
		_step()
		skipped += 1
	return skipped

func save_state() -> Dictionary:
	return {
		"version": 1,
		"pc": pc,
		"vars": vars.duplicate(true),
		"seen": seen.duplicate(true),
		"backlog": backlog.duplicate(true),
	}

func load_state(s: Dictionary) -> void:
	pc = int(s.get("pc", 0))
	vars = (s.get("vars", {}) as Dictionary).duplicate(true)
	seen = (s.get("seen", {}) as Dictionary).duplicate(true)
	backlog = (s.get("backlog", []) as Array).duplicate(true)
	history = []
	_revealed = false
	_reveal_chars = 0
	_current_line = {}
	_step()

static func demo_script() -> Array:
	return [
		{"kind": "label", "name": "start"},
		{"kind": "line", "id": "l1", "speaker": "Aster", "text": "The lanterns are lit along the pier."},
		{"kind": "line", "id": "l2", "speaker": "Bram", "text": "Then we should go before the tide turns."},
		{"kind": "choice", "options": [
			{"text": "Offer to carry the rope.", "set": "affection", "add": 2, "target": "help"},
			{"text": "Ask about the old map.", "set": "affection", "add": 1, "target": "ask"},
			{"text": "Say nothing.", "target": "quiet"},
		]},
		{"kind": "label", "name": "help"},
		{"kind": "line", "id": "l3", "speaker": "Bram", "text": "You always know what to do."},
		{"kind": "jump", "target": "merge"},
		{"kind": "label", "name": "ask"},
		{"kind": "line", "id": "l4", "speaker": "Bram", "text": "The map is older than the harbor."},
		{"kind": "jump", "target": "merge"},
		{"kind": "label", "name": "quiet"},
		{"kind": "line", "id": "l5", "speaker": "Aster", "text": "The wind fills the silence."},
		{"kind": "label", "name": "merge"},
		{"kind": "if", "cond": {"var": "affection", "op": ">=", "value": 2}, "target": "warm"},
		{"kind": "line", "id": "l6", "speaker": "Bram", "text": "We walk on in quiet company."},
		{"kind": "jump", "target": "end"},
		{"kind": "label", "name": "warm"},
		{"kind": "line", "id": "l7", "speaker": "Bram", "text": "Stay close. The night is kind to us."},
		{"kind": "label", "name": "end"},
		{"kind": "line", "id": "l8", "speaker": "Aster", "text": "The pier fades behind us."},
		{"kind": "end"},
	]
