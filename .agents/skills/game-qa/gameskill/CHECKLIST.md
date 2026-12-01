# Novel to Game: QA: self-check / 自检清单

- [ ] 六项证据必须来自同一次完整运行 / All six checks must come from one full run
- [ ] 未运行或失败的必需项不能算整体 PASS / Not-run or failed required checks cannot be PASS
- [ ] 缺口写结构化 limitation，不发明 PASS_WITH_GAPS / Record gaps as structured limitations, never invent PASS_WITH_GAPS
- [ ] 证据路径用相对路径，不复制命令 / Use relative evidence paths, do not copy commands
- [ ] 运行环境与 brief 冲突时先报错，不由 QA 猜值 / Report runtime conflicts with the brief, do not guess
