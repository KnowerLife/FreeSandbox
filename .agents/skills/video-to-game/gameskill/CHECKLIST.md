# Video to Game: self-check / 自检清单

- [ ] 视频必须是原创概念和原创玩法，不出现现有游戏的角色、标志、名字或关卡 / The clip is an original concept: no characters, logos, names or levels from existing games
- [ ] 先跑 study_video.py，写完规格（机位、主角、一个核心机制、调色板、光照）再写代码 / Run study_video.py and write the spec before any code
- [ ] 游戏有完整循环：操作、目标、反馈、结束、重开，并暴露 window.__game / A full loop (controls, goal, feedback, end, restart) and window.__game
- [ ] 每次改画面都在同样三个时间点出 side_by_side 对比图 / Every look change is checked on side-by-side pairs at the same three times
- [ ] 录一段键盘试玩：0 个控制台错误、不掉出地图、没有空白秒 / A recorded keyboard take: zero console errors, no fall, no dead second
- [ ] 如实列出和视频不一样的地方；用了 fal 就列出每次调用和费用 / List honestly what differs from the video; list every fal call and its cost if fal was used
