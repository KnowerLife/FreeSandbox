## 这个 skill 做什么

把已经确认的 UI 设计图（或拆好的美术素材）完整落进 Godot：搭好能在编辑器里直接看到的 .tscn 场景，接上数据、焦点和进出路径，最后在目标分辨率下运行截图并和参考图对比。附带 5 个 Python 小工具：白底转透明、透明度检查、拼图对比表、参考图与运行截图的差异对比、九宫格和拉伸变形检查。

## 什么时候用

- 手上有确认过的界面设计，要做成 Godot 里真正能用的界面
- 要求“和设计图一模一样”的还原
- 接手的 UI 是在代码里拼出来的，想改成场景文件

## 怎么装

下载本页的 ZIP，把 `godot-ui-integration/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`scenes/shop.tscn` 是在场景文件里摆好的商店弹窗（3 张卡片的示例状态都写在场景里），`shop.gd` 只负责填数据、焦点、购买和关闭，`main.tscn` 是进入和退出的路径；`scenes/bad_panels.tscn` 故意放了一个被拉变形的横幅和九宫格边距过大的面板，给检查工具找。`assets/coin.png` 是用 skill 的 `white_bg_to_alpha.py` 从白底图转出来的。

## 我们怎么测的

在 Godot 4.7.2（xvfb 真窗口 1920×1080）下跑 17 项：场景不经过 _ready() 就有完整布局和示例文字；绑定数据后节点数不变（22 个）、面板位置不变；第 2、3 张卡片显示 Shield/90、Crown/900，买不起的按钮禁用；焦点在第一个购买按钮，ui_right 移到下一个，ui_accept 购买后金币 300→210；装饰节点不拦鼠标，点按钮中间能点到；ui_cancel 关闭弹窗、焦点回到打开按钮。再用 skill 的 5 个脚本跑 16 项：白底转透明去掉边缘白色、保留硬币内部的白色高光；透明度严格检查放行抠好的图、拒绝白底原图；拉伸检查放行商店场景、找出 300×80 横幅被拉到 900×400 和九宫格边距超过一半；参考图与运行截图的平均差 0.0022，面板偏 40 像素时升到 0.0276；画面比例不同会拒绝对比。发现 2 个上游问题：SKILL.md 里写的 `reference_parity_audit.py reference.png runtime.png` 用法跑不通，脚本要求 `--reference` 和 `--runtime` 参数；拉伸检查不会跟进实例化的子场景，要对每个子场景单独跑。Godot MCP 没有测（box 上没有）。结果在 `gameskill/test-report.json`。

## 搭配

- `game-ui-ux`：HUD、菜单和安全区的设计规则
- `godot-nodes-scenes`：场景和节点组织
- `game-ui-kit`：现成的 UI 组件
