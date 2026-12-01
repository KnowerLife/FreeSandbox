# Godot Export: self-check / 自检清单

- [ ] 导出模板版本和编辑器完全一致 / Export templates match the editor version exactly
- [ ] 命令行里的预设名和 Project > Export 里一字不差（区分大小写） / The CLI preset name matches Project > Export exactly, case included
- [ ] 存档写到 user://，不写 res:// / Saves go to user://, never res://
- [ ] .txt 等非资源文件加进了预设的导出过滤 / Non-resource files such as .txt are added to the preset's export filter
- [ ] Web 导出没开线程，或者服务器发了 COOP/COEP 头 / The Web export has threads off, or the server sends COOP/COEP headers
