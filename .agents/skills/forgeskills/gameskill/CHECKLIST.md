# ForgeSkills: self-check / 自检清单

- [ ] 先用 gamedev-orchestrator 写六行合同，没写验收门槛就不开工 / Write the orchestrator's six-line contract first; no gate, no build
- [ ] 每轮只改一处，改完用同一机位、同一工具再量一次 / One change per pass, then measure again from the same camera with the same tool
- [ ] 对比用透明背景渲染（film_transparent），参考图背景要能和深色衣服分开 / Compare alpha renders; the reference backdrop must key apart from dark clothing
- [ ] 脚本退出 0 不算通过，要看 compare、validate、tile_seam_check 的结果 / Exit 0 is not a pass; read the compare, validate and seam-check results
- [ ] 改完技能跑 validate_skills.py 和 token_budget.py --strict / After editing a skill, run validate_skills.py and token_budget.py --strict
