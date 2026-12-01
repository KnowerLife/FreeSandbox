extends RefCounted
# Small branching graph; choices carry conditions and set flags.

const NODES: Dictionary = {
	"start": {"text": "The elder eyes your pack.", "choices": [
		{"text": "I'll gather herbs.", "next": "accept", "set": "accepted_herbs"},
		{"text": "Not now.", "next": "decline"},
	]},
	"accept": {"text": "Three herbs, then. Go well.", "choices": []},
	"decline": {"text": "The road is long. Return when ready.", "choices": []},
}

var flags: Dictionary = {}

func choose(node_id: String, index: int) -> String:
	var node: Dictionary = NODES[node_id]
	var choices: Array = node["choices"]
	if index < 0 or index >= choices.size():
		return node_id
	var c: Dictionary = choices[index]
	if c.has("set"):
		flags[String(c["set"])] = true
	return String(c["next"])

func has_flag(f: String) -> bool:
	return bool(flags.get(f, false))
