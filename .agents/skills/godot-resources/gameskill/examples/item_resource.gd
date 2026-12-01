extends Resource
# Pure data resource: an item template.

@export var id: StringName = &""
@export var display_name: String = "Item"
@export_multiline var description: String = ""
@export var max_stack: int = 99
@export var value: int = 0
@export var tint: Color = Color(0.8, 0.8, 0.8)
