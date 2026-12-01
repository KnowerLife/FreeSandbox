# Effekseer VFX (game effects as code, checked in a real Godot render): self-check / 自检清单

- [ ] 先跑 vfx doctor，按它的 next 做；下载前先问用户 / Run vfx doctor first and follow its next steps; ask the user before the download
- [ ] 动手前读 craft、design、layering、timing、skeletons 五篇 / Read craft, design, layering, timing and skeletons before writing
- [ ] lint 没有 error，build 成功 / lint has no errors and build succeeds
- [ ] 每一轮都打开 review 返回的图片亲眼看，一轮只改一类问题 / Open every image the review returns each round; fix one class of problem per round
- [ ] 评分交给没看过 recipe 的另一个 agent（vfx-review），作者不给自己打分 / Scoring goes to a separate agent with vfx-review; the author never scores its own effect
- [ ] 没有 build 和 render 时，明确说「未编译、未渲染验证」 / Without build and render, say plainly the effect is not compiled and not render-verified
