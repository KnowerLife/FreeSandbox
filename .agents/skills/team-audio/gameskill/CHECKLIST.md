# Team Audio (Claude Code Game Studios): self-check / 自检清单

- [ ] 开始前说明本次会启动哪些 agent、哪些不会启动（按 team.size） / Announces which agents this run spawns and which it won't, per team.size
- [ ] 每个 agent 写到自己的 production/audio/<功能-slug>/ 文件，互不共用 / Each agent writes its own production/audio/<feature-slug>/ file, never a shared one
- [ ] 只靠声音传达的关键玩法事件标为 BLOCKING，补上画面提示或字幕才继续 / A gameplay-critical event with only sound is BLOCKING until a visual cue or subtitle is added
- [ ] 没配置引擎时写明 Engine validation: NOT ASSESSED，结论不是单纯的 COMPLETE / With no engine configured it records Engine validation: NOT ASSESSED and never gives a plain COMPLETE
- [ ] 最终音频设计文档写入 design/audio/ 之前先问用户 / Asks before writing the final audio design to design/audio/
