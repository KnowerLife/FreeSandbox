## 这个 skill 做什么

Godot 4 着色器入门：2D 着色（染色、滚动 UV、噪声溶解）、3D 边缘光、读取屏幕做后处理，以及从 Godot 3 迁移时的改名和常见坑。

## 什么时候用

- 给 2D 精灵加染色、溶解、滚动效果
- 给 3D 物体加边缘光
- 把 Godot 3 的着色器迁到 Godot 4

## 怎么装

下载本页的 ZIP，把 `godot-shaders/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程，`shaders/` 里是 skill 的 4 个着色器原样文件，`lab.gd` 把它们分别渲染到 SubViewport 里。

## 我们怎么测的

在 Godot 4.7.2（xvfb + OpenGL 3）下读回像素跑 11 项检查：染色把白色变成红色；滚动速度 0 时贴图不动，速度 2 时随 TIME 移动；溶解 0 全保留、0.5 去掉一部分、1 全部去掉；没有灯光和环境光时，球体边缘的边缘光明显比正中亮且偏蓝；屏幕模糊把黑白分界变成灰色，平坦区域不变。结果在 `gameskill/test-report.json`。

## 搭配

- `game-feel`、GameSkill 的 hit-juice：受击闪白、溶解消失
- `scenario-godot-vfx`：粒子和拖尾
- `shader-programming`：引擎无关的着色器原理
