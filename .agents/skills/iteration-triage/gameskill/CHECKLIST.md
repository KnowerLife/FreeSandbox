# Iteration Triage (playtest feedback into measured fixes): self-check / 自检清单

- [ ] 每条都有玩家原话（或回退来源）和一个类别 / Every item quotes the player (or names the regression) and has one class
- [ ] triage.mjs --strict 通过：0 lint 错误、没有回退 / triage.mjs --strict passes: no lint errors, no regressions
- [ ] 每个改动都是必要的：去掉它检查就不通过 / Each change is needed: its check fails without it
- [ ] 改完之后又请人玩了一次 / Players tried the new build before the next round
