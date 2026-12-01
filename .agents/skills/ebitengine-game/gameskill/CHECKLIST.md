# Ebitengine Game: self-check / 自检清单

- [ ] 命令从 skill 目录解析路径，不从游戏目录 / Resolve script paths from the skill folder, not the game folder
- [ ] 规则放在 Update，Draw 只画，不推进游戏、不读输入边沿、不播音效 / Rules in Update; Draw only draws, never advances play, reads input edges or starts sounds
- [ ] 时间用 tick 或固定 dt，不用 ActualTPS / Time in ticks or a fixed dt, never ActualTPS
- [ ] 改完循环、输入、音频代码后跑 check_ebitengine.py / Run check_ebitengine.py after changing loop, input or audio code
- [ ] 浏览器版本要用 HTTP 打开并看控制台 / Open browser builds over HTTP and read the console
- [ ] 交付时写清楚跑过什么、没验证什么 / Hand off what was run and what is still unverified
