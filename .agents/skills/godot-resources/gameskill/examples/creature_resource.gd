extends Resource
# Creature template that embeds a stats sub-resource and a loot array.

@export var id: StringName = &""
@export var display_name: String = "Creature"
@export var stats: Resource = null
@export var loot: Array[Resource] = []
