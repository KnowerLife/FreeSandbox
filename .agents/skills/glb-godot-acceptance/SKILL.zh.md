# GLB → Godot 验收

GameSkill 原创（MIT）。模块：引擎基础 · 入门。

模型渲染图好看不算做完，要游戏能用才算：尺寸对、站在地面上、带碰撞体和代码要播的动画、运行不报错。这个 skill 把这件事变成一条命令：`tools/accept.py` 临时建一个 Godot 项目，像游戏里的普通文件一样导入 GLB，跑 `tools/accept.gd` 里的检查，逐项打印 PASS / FAIL，每个失败都附修法。

## 用法
```bash
python3 tools/accept.py model.glb --size 0.46,1.4,0.33 --tris 3000 --clips open   # 0 通过，1 有失败，2 跑不起来
python3 tools/accept.py model.glb --json --report report.json
python3 tools/accept.py model.glb --collider auto      # 原型阶段：文件里没有碰撞体时自动生成凸包，只警告
python3 tools/accept.py model.glb --clips open --shot accept.png   # 出一张 Godot 渲染图（无界面机器用 xvfb-run）
```
`godot` 不在 PATH 里时设 `GODOT=/path/to/godot`。需要 Godot 4.2 以上（实测 4.7.2）和 Python 3，不用装插件。`--size` 是 Godot 坐标下的宽、高、深（米，Y 朝上）；不知道的参数可以不填，对应项只报告（WARN），不判失败。

## 检查项
- import：Godot 导入时没有报错（常见原因：贴图没打包进 .glb、用了 Draco 压缩）
- loads：能作为场景打开
- tris：三角面数不超过 `--tris`（AI 生成的模型常有几十万面）
- size：包围盒和 `--size` 相差不超过 5%（大 100 倍通常是按厘米建的模）
- ground：最低点在 y = 0（原点在中间会浮空或陷地）
- centred：原点在物体正下方
- materials：每个面都有材质
- colliders：文件自带碰撞体（Blender 里用 `-convcolonly` / `-colonly` 后缀的代理网格）
- clips：`--clips` 里的动画都在（常见是还叫 `Action.001` 或 `NlaTrack`）
- physics：放到地面上，120 帧后不下陷、倾斜小于 10°、静止
- errors：检查过程中 Godot 没有报错

## agent 步骤
1. 导出前先问清游戏需要什么：尺寸（米）、平台面数预算、代码要播的动画名、静态还是物理物体。
2. 从 Blender 导出 glTF 2.0 Binary：Y 朝上、应用缩放、原点在底部；加碰撞代理网格；动画按代码里的名字命名。
3. 运行 `accept.py`，逐条看 FAIL 和 `fix`，改源文件，不改导入设置。
4. 直到打印 `ACCEPTED` 才说模型做完了，并引用报告里的尺寸、面数和动画名。
5. AI 生成的模型先减面（Blender Decimate 修改器，比例 = 预算 / 当前面数），再验收。

## 示例
`example/moss-mailbox.glb` 是我们自己设计的花园道具「青苔信箱」：立柱、长青苔的箱顶、前盖和侧边小旗，164 个三角面，高 1.395 米，带 `open` 动画和两个凸包碰撞代理。`blender/make_mailbox.py` 生成它；加 `--broken` 会生成一份故意出错的副本（厘米单位、原点在中间、没有碰撞体、动画叫 `NlaTrack`、箱顶面数超标），用来验证每一项都能抓到。

## 局限
- 掉落测试把整个模型当一个刚体，带铰链的部件和布娃娃要自己加关节。
- 三角网格碰撞体（`-col`、`-colonly`）用它的凸包来测，因为 Godot 不能让三角网格动起来。
- 只检查 Godot 看到的数据，不评判好不好看，记得再看一眼 `--shot` 渲染图。
