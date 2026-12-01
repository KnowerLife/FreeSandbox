extends Node

signal pinged(value: int)

func make_label(text: String) -> String:
	return "label:" + text

func fire(value: int) -> void:
	pinged.emit(value)
