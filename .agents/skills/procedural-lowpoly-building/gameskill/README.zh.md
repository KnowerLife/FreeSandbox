## 这个 skill 做什么

GameSkill 原创（MIT）。用代码而不是模型文件搭建风格化的低模建筑：一个小小的 ModelKit（盒子、宽深独立的 loft、人字屋顶、四坡屋顶、棱柱、成组的窗户），一份建筑规格，再加一个校验器：地块和限高、按等级的三角形预算、网格封闭且朝外、每个部件都有支撑、屋顶是否水平、只在侧面收窄这类意图（用正交剪影测量），最后渲染正、侧、顶和 3/4 视图，并要求渲染出的剪影和几何测量一致。

## 什么时候用

- 在做城市建造、棋盘或经营类游戏，建筑用代码生成
- 某栋建筑“从侧面看不对”
- 想让很多建筑在小尺寸下仍然好认、而且便宜

## 怎么装

下载本页的 ZIP，把 `procedural-lowpoly-building/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。建模和校验模块没有依赖，渲染用随附的 three.js r186。

## 最小示例

三栋原创建筑：街角面包店（1 级）、带钟楼的市场大厅（2 级）、港口办公塔楼（3 级，只在侧面收窄、平屋顶）。`node test/serve.mjs` 后打开 `http://localhost:8770/` 看转台，`/?sheet` 看所有建筑的四视图对照。

## 我们怎么测的

`npm test` 跑 11 个 Node 测试：基础形体的体积和朝向、三栋建筑全部通过，还有一组故意做坏的例子必须被抓出来：超出地块、超高、超预算、网格开口、法线朝内、悬空细节、没有支撑的体块、抬高的屋顶角、直板楼和四面收分的塔楼。`npm run test:browser` 在无头 Chrome 里做 9 项检查，包括渲染出的正面和侧面剪影与几何测量的重合度（IoU > 0.9）。

## 致谢

工作流思路来自 Derek Wang 的 OpenCityMaker（MIT）里的 building-reference-modeling skill：多视角参考、先体量后立面、按等级分配细节、在正侧视图里检查平屋顶和单向收分。文字和代码都是我们自己写的，三栋建筑都是原创的通用设计，不是真实地标。

## 搭配

- `multiview-to-web-3d-asset`：用 AI 图生 3D 做道具和角色
- `threejs-glb-scene-assembly`：把模型放进 three.js 场景
- `procedural-gen`：程序化生成城市布局
