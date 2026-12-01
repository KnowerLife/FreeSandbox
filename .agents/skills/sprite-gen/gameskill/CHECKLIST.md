# sprite-gen: self-check / 自检清单

- [ ] 先跑 sprite-gen workflow --kind sprite 看引导，只补问缺的服务商和动作 / Run sprite-gen workflow --kind sprite first and only ask for the missing provider or motion choices
- [ ] 只在作者说的 .venv 里运行，不用系统 Python / Run only from the .venv the author asks for, not the system Python
- [ ] 红色或品红附近的角色用绿色抠像底，不用品红 / Use a green chroma key, not magenta, for red or magenta-adjacent subjects
- [ ] 交付前看每个状态的 GIF 和接触表，确认没有底色残边 / Check each state's GIF and contact sheet for chroma fringes before delivery
- [ ] 走路和跑步循环在 motion QA 通过前都算实验品 / Walk and run loops stay experimental until motion QA passes
- [ ] 视频转循环：角色身上没有绿色时用 --spill full（或 --spill auto 加 --reference 原图），否则两腿之间的窄缝会留绿 / Video loops: use --spill full (or --spill auto with --reference) for a subject with no green, or the slit between the legs stays green
- [ ] 多方向走路循环跑 video-cycle-align，正面或背面认不出脚时用 --foot 指定 / Run video-cycle-align across a walk's directions and name the foot with --foot where a front or back view cannot tell
- [ ] 生图和视频用你自己的 codex、grok 登录或 API key，key 不写进项目 / Generation uses your own codex or grok login or API key; never write keys into the project
