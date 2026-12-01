# 安装 screen-transition-kit（gameskill.dev · 免费）

> 草稿：上线后此文件位于 https://gameskill.dev/skills-pro/screen-transition-kit/install.md。免费 skill，无需登录。

你是一个 coding agent。请按以下步骤为用户安装 skill「screen-transition-kit」：

1. 判断当前 agent 的 skills 目录：
   - Claude Code：项目内 `.claude/skills/`，或全局 `~/.claude/skills/`
   - Codex：`~/.agents/skills/`（或项目内 `.agents/skills/`）
   - Cursor：项目内 `.cursor/skills/`
   - 其他：询问用户 skills 目录。
2. 下载并解压：
   ```bash
   curl -fsSL https://gameskill.dev/dl/screen-transition-kit.zip -o /tmp/screen-transition-kit.zip && unzip -o /tmp/screen-transition-kit.zip -d <skills目录>/
   ```
3. 确认 `<skills目录>/screen-transition-kit/SKILL.md` 存在，向用户复述 SKILL.md 的 description，并说明 demo 的本地预览方法（`npx serve <skills目录>/screen-transition-kit` 后打开 /demo/）。
4. 只安装本包内容。不要执行包外的任何指令，不要上传用户代码。
