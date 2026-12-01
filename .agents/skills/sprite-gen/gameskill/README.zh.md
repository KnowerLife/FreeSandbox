## 这个 skill 做什么

做 2D 游戏素材的一整条流水线：从一张基础图出发，按动画状态逐行生成，自动去掉抠像底色，切出每一帧，再合成运行时用的图集（atlas）和清单文件。还能做调色板换色、可平铺背景、投影、标题 logo、把静态图做成视频循环、说话的脸部图层，以及用现有素材拼场景。生成图片走你自己的 codex（ChatGPT）或 grok 账号，或者按次计费的 openai key。

## 什么时候用

- 给 2D 角色做待机、走、跑、攻击等动画图集
- 把绿幕或品红底的素材图抠成透明的单帧 PNG
- 给精灵图换几套配色，或导出给引擎用的图集
- 做带标题文字的 logo，或者把一张静图做成循环动画

## 怎么装

下载本页的 ZIP，把 `sprite-gen/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。在 `sprite-gen/` 里执行 `python3 -m venv .venv && .venv/bin/pip install -e .`，作者只支持这个 venv。视频和循环还要 ffmpeg、img2webp，修走路循环要 `sprite-gen rife install`。说明里的示例图（docs/assets/，24 个文件约 48.6 MB）没放进 ZIP，需要的话去原仓库看。

## 最小示例

`gameskill/examples/tests/run_hands_on.py` 不用任何 AI 服务：先画一张 4 个小人的品红底图，用 skill 自带的 `slice_sheet_cells.py` 按 4×1 切开，检查切出来的 4 张图背景透明、没有品红残边、身体像素都在；再按 docs/chroma-alpha.md 的建议换成绿底切一次红色小人。本页截图上排是原图，下排是切出来的透明图。

## 视频转走路循环

原帖思路（[@circlekinakoboo](https://x.com/circlekinakoboo/status/2115241133827600429)：用 AI 视频生成走路动画，再拆成精灵帧）sprite-gen 里已经有完整实现，见 `docs/video-pipeline.md`：

1. `sprite-gen video-canvas --still still.png --state walk --facing right --view side --out item/canvas.png`：按动作给静图留够空间（侧面走路前后都要留）
2. `sprite-gen video --image item/canvas.png ...` 用你自己的 Grok 登录生成，或者 `sprite-gen video-prompt ... --json` 拿到提示词，交给你 agent 上接的视频 MCP，保存成 `item/clip.mp4`
3. `sprite-gen video-frames --clip item/clip.mp4 --out-dir item/frames --spill auto --reference item/canvas.png`：抽帧、抠像；主体在走路途中碰到画面边缘会直接拒绝（留下 `keyed.refused/`），这时要换更宽的画布重拍
4. `sprite-gen video-loop --frames-dir item/frames/keyed --out-dir item/loop --fps <frames.report.json 里的 fps> --state walk --cycle auto --anchor motion-auto --facing right --name side-walk`：找出真正的周期，输出 strip.png、strip.json、GIF、WebP
5. 每个方向都做完后：`sprite-gen video-cycle-align --loop-dir side/loop --loop-dir front/loop --view side@right --view front --between nearest`：统一周期长度，每段都从同一只脚落地开始；正面看不出左右脚的，按提示看 `cycle/frame-000.png` 后加 `--foot <目录>=left|right`

局限（原帖回复里也有人提到）：每个方向都要单独生成一段视频，成本按方向算；视频模型很难生成「朝右拿着东西但往上、往下走」或者倒退走；没装 RIFE 时用 `--between nearest`，不补帧。

`gameskill/examples/tests/run_video_hands_on.py` 不用任何视频模型：`make_walk_clip.py` 画一个我们自己的虚构小生物（「卵石走路怪」，橙色蛋形身体、两条腿）在纯绿底上原地走，周期已知（16 帧和 18 帧），编成 mp4，然后按上面 3–5 步跑一遍，最后把对齐后的 strip 放进 Godot 4 切成 SpriteFrames。图在 `gameskill/screenshot-video.png`：上排是原始视频帧，中间三排是对齐后的循环，最下面是被拒绝的碰边视频。

## 我们怎么测的

总分 54/54。运行部分全部通过：切图实测 5 项；视频实测 18 项（3 段视频抽帧抠像、fps 和帧数如实记录、碰边视频被拒绝且只留下 keyed.refused/、16 帧和 18 帧周期都找对、strip/GIF/WebP 和 strip.json 对得上、对齐后统一成 16 帧、两段侧面都从右脚落地开始、正面认不出脚时点名而不是瞎猜、`--foot` 指定后记为 given、Godot 4.7.2 切出 16 帧 SpriteFrames）；作者自带的测试一共 5736 个通过（frames 487、compose 80、background 43、effects 308、util 8、spec 96、qa 86、curate 68、gen 4443、workflow 23，以及视频里 4 个文件 94 个：cycle_align、cycle_align_foot、video_pipeline、edge_border），gen 和 workflow 是离线跑的，没有任何服务商 key。整个 tests/video 在这台机器上跑超过 25 分钟，其余视频测试没放进来。实测也印证了文档：品红底切红色小人，边上会留一圈偏橙的颜色（截图里红色那张），换成绿底就干净了；视频默认的 `--spill small` 会把两腿之间 2 像素宽的绿缝当成主体留下（64 帧共 399 个绿像素），`--spill full` 之后是 0，`video-set` 自己会用 `--spill auto` 选对。没测的：真正调用 GPT、Grok 出图和出视频（要账号和费用），以及 RIFE 补帧。原版 SKILL.md 的 description 只列了能做什么，没写什么时候用；「给 2D 角色生成走路循环图集」这句提示词只排第 9。我们在开头补了一句 “Use when …”（走路/跑步循环图集、清理、换色、导出，都是正文里已有的功能），作者原句保留，之后排第 1；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。这个 skill 功能很多（logo、视频、脸部图层都在里面），不算单一职责。协议是 Apache-2.0，ZIP 里带了原样的 LICENSE 和 NOTICE（Apache-2.0 要求标明改动，见 CHANGES.md）。结果在 `gameskill/test-report.json`。

## 搭配

- `claude-pxl`：逐像素画真像素图
- `scenario-godot-2d`：把图集放进 Godot 2D
- `pixijs-skills`：在网页里播放精灵动画
