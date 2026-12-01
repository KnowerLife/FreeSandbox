## 这个 skill 做什么

把游戏的视觉方向变成一套统一、能直接进引擎的素材：先看现有素材、定技术参数（尺寸、透明、调色板、过滤）、写美术方向说明和素材清单、先定一个样板再成套制作、确定性地规范化、在实际尺寸下检查，并记录来源和授权。生成图片只是其中一个工具，不能当作可上线的证明。

## 什么时候用

- 给游戏定美术方向和风格说明
- 检查精灵图的尺寸、透明和颜色数
- 做素材的预览总表和来源记录

## 怎么装

下载本页的 ZIP，把 `create-game-assets/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/create-game-assets/install.md

## 最小示例

`gameskill/examples/` 用 Pillow 程序化生成一套原创的“苔藓甲虫”素材（4 帧行走、一块可平铺的苔藓石砖）和两个故意做错的文件，填好 skill 自带的素材清单和美术方向模板，再原样调用 skill 的 `scripts/asset_report.py` 和 `scripts/build_preview_sheet.py`。

## 我们怎么测的

总分 29/29。在 Python 3.13 + Pillow 12.3 下跑检查（没有图片生成工具，走 skill 里“没有生成工具”的那条路）：4 帧都是 64×64、带透明、颜色不超预算；把背景烤死的假透明图被 `--require-alpha` 拒掉；尺寸不对的被 `--expect-size` 拒掉；颜色预算太紧时石砖被拒；预览总表尺寸符合脚本参数；4 帧共用一套调色板、脚都在最后一行；石砖接缝处的色差和内部差不多，而一张渐变对照图会被同一个检查判为不可平铺；清单符合模板结构，标为通过的条目都有来源和授权。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-art-bible`：写美术圣经
- `claude-pxl`：像素画
- `sprite-gen`：生成精灵动画
