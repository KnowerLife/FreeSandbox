extends Control
## UI for the Lantern Keep dialogue box.

@onready var speaker_label: Label = %SpeakerLabel
@onready var text_label: Label = %TextLabel
@onready var choices_box: VBoxContainer = %ChoicesBox

var runner: RefCounted


func _ready() -> void:
	runner = load("res://runner.gd").new()
	var base := ProjectSettings.globalize_path("res://")
	var graph_path := base.path_join("../dialogue/ferry.json")
	var strings_path := base.path_join("../dialogue/strings.en.json")
	runner.load_graph(graph_path)
	var f := FileAccess.open(strings_path, FileAccess.READ)
	if f != null:
		runner.set_strings(JSON.parse_string(f.get_as_text()))
		f.close()
	runner.line_shown.connect(_on_line_shown)
	runner.choices_shown.connect(_on_choices_shown)
	runner.continue_shown.connect(_on_continue_shown)
	runner.closed.connect(_on_closed)
	runner.start()


func _on_line_shown(speaker: String, text: String) -> void:
	speaker_label.text = speaker
	text_label.text = text
	_clear_choices()


func _on_choices_shown(choices: Array) -> void:
	_clear_choices()
	for choice in choices:
		var btn := Button.new()
		btn.text = runner.localize(choice["text"])
		btn.pressed.connect(_on_choice_pressed.bind(choice))
		choices_box.add_child(btn)


func _on_continue_shown() -> void:
	_clear_choices()
	var btn := Button.new()
	btn.text = "Continue"
	btn.pressed.connect(_on_continue_pressed)
	choices_box.add_child(btn)


func _on_closed() -> void:
	_clear_choices()
	speaker_label.text = ""
	text_label.text = "— end of dialogue —"


func _clear_choices() -> void:
	for child in choices_box.get_children():
		child.queue_free()


func _on_choice_pressed(choice: Dictionary) -> void:
	runner.choose(choice)


func _on_continue_pressed() -> void:
	runner.continue_()
