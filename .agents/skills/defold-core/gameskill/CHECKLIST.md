# Defold Core: self-check / 自检清单

- [ ] game.project 里的路径带编译后缀 c（/main/main.collectionc） / game.project paths carry the compiled c suffix
- [ ] 改完文件先跑 check_defold_project.py，直到退出码 0 / Run check_defold_project.py until it exits 0
- [ ] require 用点号路径（modules.util），不用斜杠 / require uses dotted paths, not slashes
- [ ] 每个被 proxy 加载的 collection 有唯一的 name / Every proxied collection has a unique name
- [ ] 冒烟测试看日志里的完成标记和 ERROR 行，不只看退出码 / Judge a smoke run by its done marker and ERROR lines, not the exit code
- [ ] 引擎运行总是加超时 / Always run the engine under a timeout
