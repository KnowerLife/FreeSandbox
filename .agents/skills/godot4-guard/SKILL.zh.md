# Godot 4 守卫（godot4-guard）

GameSkill 原创（MIT）。模块：引擎基础 · 入门。

编程 agent 是从多年的 Godot 3 教程里学的 GDScript，所以总在写 `export var`、`yield`、`KinematicBody2D` 和 `move_and_slide(velocity, Vector2.UP)`。而 Godot 在脚本加载失败或运行时找不到节点时照样以 0 退出，"能跑起来"什么都证明不了。`tools/guard.py` 把这两件事变成一道关卡。

![示例项目 Beacon Keeper（灯塔看守）守卫运行后的画面](shots/beacon-keeper.png)

## 用法
```bash
python3 tools/guard.py path/to/project                                  # 只做 lint，不需要 Godot
python3 tools/guard.py path/to/project --godot "$GODOT" --run res://main.tscn --frames 600 --expect "LEVEL READY"
python3 tools/guard.py path/to/project --fix                            # 就地改写机械性的改名
python3 tools/guard.py path/to/project --godot "$GODOT" --json guard.json
```
退出码 0 = `GUARD CLEAN`，1 = 有问题（每条都带 `fix:`），2 = 跑不起来。也可以用 `GODOT` 环境变量代替 `--godot`。

1. **lint**（.gd、.tscn、project.godot；忽略注释和字符串）——规则见下表。
2. **parse**——把项目复制到临时目录，`godot --headless --import`，再加载每个脚本并检查能否实例化；出现任何 `Parse Error`、`SCRIPT ERROR` 或 `ERROR:` 即失败。
3. **run**（`--run`）——无界面运行场景 `--frames` 帧，有任何报错即失败。`--expect TEXT` 还要求游戏输出里出现这一行：让游戏在达到你关心的状态时 `print()` 一句，这样运行证明的是游戏能用，而不只是能启动。

## 规则（auto = `--fix` 会自动改写）
| 规则 | Godot 3 | Godot 4 |
| --- | --- | --- |
| export-var（auto） | `export var x = 1` | `@export var x: int = 1` |
| onready-var（auto）、tool-keyword（auto） | `onready var`、`tool` | `@onready var`、`@tool` |
| yield（auto） | `yield(t, "timeout")` | `await t.timeout` |
| connect-3（auto） | `connect("sig", self, "m")` | `sig.connect(m)` |
| instance（auto）、change-scene（auto） | `.instance()`、`change_scene(p)` | `.instantiate()`、`change_scene_to_file(p)` |
| rand_range、deg2rad、stepify、empty、os-ticks、update-redraw（auto） | `rand_range`、`deg2rad`、`stepify`、`.empty()`、`OS.get_ticks_msec`、`update()` | `randf_range`、`deg_to_rad`、`snapped`、`.is_empty()`、`Time.get_ticks_msec`、`queue_redraw()` |
| setget | `var x setget s` | `var x = 0: set = s` 或 `set(value):` 块 |
| node-renames | `KinematicBody2D`、`Spatial`、`Position2D`、`Sprite`、`Area`…… | `CharacterBody2D`、`Node3D`、`Marker2D`、`Sprite2D`、`Area3D`…… |
| move-and-slide-args | `move_and_slide(v, up)` | `velocity = v; up_direction = up; move_and_slide()` |
| file-new、funcref、pool-array、rect-props | `File.new()`、`funcref`、`PoolStringArray`、`rect_size` | `FileAccess.open`、`Callable`、`PackedStringArray`、`size` |
| engine-3-config、tscn-format | `config_version=4`、`format=2` | 在 Godot 4 里打开并重新保存 |

非 auto 的规则会改变行为或类型，要手工修，然后再跑一次守卫。

## Agent 流程
1. 每次写完或改完 GDScript，带 `--godot` 和主场景的 `--run` 跑守卫。
2. 从 Godot 3 移植：先 `--fix`，再手工修剩下的 FAIL，然后带 Godot 跑到 CLEAN。
3. 汇报 `GUARD CLEAN`、帧数和 `--expect` 那一行；不要只说"能跑"。

## 自检
- `guard.py ... --godot ... --run ...` 输出 `GUARD CLEAN`
- `--expect` 是游戏只在真正正常时才会打印的一行
- 没有可应用的 `--fix` 了（再跑一次 `--fix` 不改任何东西）

## 文件
- `tools/guard.py` lint、修复、解析和运行（只用 Python 3 标准库）
- `example/beacon-keeper/` 我们自己的小型 Godot 4 项目；`example/godot3-habits/` 用 Godot 3 习惯写的同一个游戏（15 处问题）；`example/runtime-error/` 能解析、运行时出错
- `test/run_tests.py` 在 Godot 4.7.2 上的 12 项检查；`test/screenshot.py` Movie Maker 渲染
