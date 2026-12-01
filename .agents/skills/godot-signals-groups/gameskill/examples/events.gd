extends Node
## Global event bus (autoload pattern). Added in code, not via project settings.

signal score_changed(total: int)
signal wave_cleared(wave_id: int)
