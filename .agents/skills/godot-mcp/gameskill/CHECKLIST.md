# Godot MCP (bundled server, run and read errors): self-check / 自检清单

- [ ] 服务器用 node 从 skill 文件夹启动，没有用 npx 或 GitHub / The server runs with node from the skill folder, not npx or GitHub
- [ ] get_godot_version 返回了 4.x，GODOT_PATH 指对了 / get_godot_version returns 4.x, so GODOT_PATH is right
- [ ] 加素材后先跑过 godot --headless --import，load_sprite 没报 No loader / Assets were imported before load_sprite
- [ ] 游戏还在运行时读了 get_debug_output，errors 和 output 都看了 / Debug output was read while the game ran, errors as well as output
- [ ] Vector2、Color 这类属性没有靠 add_node 设置，改完看过 .tscn / Vector2 and Color were not set through add_node, and the .tscn was checked
- [ ] 结束时调用了 stop_project / stop_project was called at the end
