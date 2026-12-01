# Pattern 3: object pool, pre-warmed at load.
extends Node

@export var bullet_scene: PackedScene = preload("res://bullet.tscn")
var _pool: Array[Node2D] = []
var created := 0

func prewarm(n: int) -> void:
	for i in n:
		var b: Node2D = bullet_scene.instantiate()
		created += 1
		add_child(b)
		release(b)

func acquire() -> Node2D:
	var n: Node2D
	if _pool.is_empty():
		n = bullet_scene.instantiate()
		created += 1
		add_child(n)
	else:
		n = _pool.pop_back()
	n.set_process(true)
	n.visible = true
	return n

func release(n: Node2D) -> void:
	n.set_process(false)
	n.visible = false
	_pool.append(n)
