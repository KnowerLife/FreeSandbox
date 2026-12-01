# Diorama (pixel-art Three.js dioramas): self-check / 自检清单

- [ ] 先查资料再动手，场景里每件东西都要有出处或理由 / Research the subject first; every prop has a reason to be there
- [ ] templates 原样拷进项目再改，相机、调色板和后处理不要另写 / Copy the templates in and adapt them; do not rewrite camera, palette or post
- [ ] 所有动作都是 t 的纯函数，freeze(t) 两次画出来要一模一样 / Everything is a pure function of t; two freezes at the same t must match
- [ ] 交付前跑 shoot、audit、frames，每个角色的结论都是 ok / Run shoot, audit and frames before delivery; every entity reads ok
- [ ] Linux 上用 CHROME_PATH 指向 Chrome，QA 脚本走 SwiftShader / On Linux point CHROME_PATH at Chrome; the QA scripts use SwiftShader
