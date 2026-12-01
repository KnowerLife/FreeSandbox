## 这个 skill 做什么

GameSkill 原创（MIT）。判断一个 3D 模型是不是真的能用在游戏里：用 Godot 4 像游戏里的普通文件一样导入 GLB，然后逐项检查导入报错、三角面预算、尺寸（米，Y 朝上）、原点是否在底部、材质、碰撞体、代码要播的动画、放到地面上的掉落测试和运行报错，每个失败都给出修法。不管 GLB 来自 Blender、图生 3D 模型还是素材商店都能用。

## 什么时候用

- 从 Blender 或 AI 3D 工具导出了 GLB，放进 Godot 关卡之前
- 模型进 Godot 后大了 100 倍、浮在空中、陷进地里、没有碰撞或者动画不见了
- 想给 agent 一个「3D 资产做完」的明确标准

## 怎么装

下载本页的 ZIP，把 `glb-godot-acceptance/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。需要 Godot 4.2 以上和 Python 3；只有重新生成示例时才需要 Blender。

## 最小示例

1. `python3 tools/accept.py example/moss-mailbox.glb --size 0.46,1.4,0.33 --tris 3000 --clips open`，打印 `ACCEPTED`。
2. `blender -b --factory-startup -P blender/make_mailbox.py -- --out out/broken.glb --broken` 生成一份故意出错的副本。
3. 对它再跑一次 accept.py：面数、尺寸（大约 100 倍，提示是按厘米建的模）、原点、碰撞体、动画名和掉落测试 6 项失败，每项都附修法。

## 我们怎么测的

示例是我们自己设计的「青苔信箱」：立柱、长青苔的箱顶、能打开的前盖和侧边小旗，164 个三角面，高 1.395 米，带 `open` 动画和两个凸包碰撞代理。`test/run_tests.py` 共 24 项检查，用 Godot 4.7.2 和 Blender 5.2.3 跑：
- 随包的信箱 11 项全部通过；
- 用 Blender 脚本重新生成后再次通过，高度 1.395 米；
- 故意出错的副本退出码为 1，正好在面数、尺寸、原点、碰撞体、动画名和掉落测试 6 项失败，每项都有修法，100 倍尺寸被识别为厘米单位，运行时没有 Godot 报错；
- `--collider auto` 自动生成凸包、只给警告；文件不存在时退出码为 2。

截图是 Godot 里的渲染：左边是导入后的样子，右边是 `open` 动画播完（前盖放下、小旗翻起），半透明绿色是碰撞体。结果在 `gameskill/test-report.json`。

## 致谢

「AI 做的 3D 模型能在游戏里跑才算完成」的思路来自 X 上 @bykushnir 和 @Marlenuii 的帖子（只放链接，没有使用任何代码或文字）。代码、示例和文字都是我们自己的。

## 搭配

- `construct`：用数据描述道具，导出带部件和关节的 GLB
- `blender-export-pipelines`：从 Blender 导出到各引擎的设置
- `godot-3d-essentials`：在 Godot 里搭 3D 场景
