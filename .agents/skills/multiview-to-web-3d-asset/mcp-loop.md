# 3D MCP: agent auto-modeling loop / 3D MCP：让 Agent 自己建模、自检、优化

Checked 2026-10-28. Every config below is copied from the vendor's or the client's own docs (links
next to each block). Where a vendor documents only a launch command, we put that command into the
client's documented format and say so. We ran none of the hosted services: they are metered accounts.
以下配置均来自各家官方文档（链接附在每段旁边）。只给了启动命令的，我们按客户端官方格式填进去，并注明。
托管服务都按量计费，我们没有调用过。

## The loop / 闭环

```
generate (MCP tool)  ->  download glb  ->  inspect  ->  optimise  ->  re-inspect  ->  done | retry
生成（MCP 工具）     ->  下载 glb       ->  检查     ->  优化      ->  复检        ->  通过 | 重来
```

1. **Generate.** The agent calls the provider's MCP tool with the reference image(s) from
   `prompts/multiview-reference.md`, polls the task, downloads the glb into `raw/`.
   生成：Agent 用多视图参考图调用 MCP 工具，轮询任务，把 glb 下载到 `raw/`。
2. **Inspect the raw file.** `node scripts/inspect-glb.mjs raw/x.glb --preset web-prop --json`.
   A FAIL is expected; the JSON tells the agent triangles, bytes, texture size, bounds.
   检查原始文件：预期不通过，JSON 里有面数、大小、贴图尺寸、包围盒。
3. **Fix orientation if needed.** Image-to-3D output sits in the camera frame of the input picture
   (a three-quarter shot comes out tilted). Find the rotation once per provider/prompt style and pass
   `--rotate z:30,y:-45` (glTF axes, applied left to right).
   修正朝向：输出沿用输入图的相机方向（45° 俯视图生成的模型是斜的），用 `--rotate` 一次改正。
4. **Optimise.** `node scripts/optimize-glb.mjs raw/x.glb out/x.glb --preset mobile-prop --rotate ... --report out/x.json`.
   The report includes the shape deviation (raw vs output, % of bbox diagonal) and `mode`
   (`seam-safe`, or `permissive` when UV seams stalled the first pass).
   优化：报告里有外形偏差（原始 vs 输出，占包围盒对角线的百分比）和 `mode`。
5. **Re-inspect with a shape gate.**
   `node scripts/inspect-glb.mjs out/x.glb --preset mobile-prop --ref raw/x.glb --rotate ... --max-deviation 1`.
   Exit 0 = ship. Exit 2 = over budget or the shape moved more than 1% (p95).
   复检：退出码 0 可交付；2 表示超预算或外形 p95 偏差超过 1%。
6. **Retry rules for the agent.** Over budget on triangles only: lower `--max-tris` or use a smaller
   preset. Shape gate fails: raise the budget one preset, or regenerate with a cleaner reference
   (plain background, no thin parts). Never loop more than 3 generations without asking the user:
   each one spends credits.
   重试规则：只是面数超：换小一级预设；外形超标：放宽一级预设或换更干净的参考图重新生成。
   连续生成不超过 3 次就要问用户，每次都花钱。
7. **Write `asset.json`** (provider, model, date, licence, commands, numbers; template in `providers.md`).

Paste this into the agent as the task / 给 Agent 的任务模板:

> Generate a 3D model of <thing> from refs/front.png with the <provider> MCP. Download the glb to raw/.
> Run inspect-glb (web-prop, --json), then optimize-glb with --preset mobile-prop --report, then
> inspect-glb again with --ref raw/<file> --max-deviation 1. If it fails, follow the retry rules in
> mcp-loop.md. Stop after 3 generations and show me the numbers. Write asset.json at the end.

## Hi3D / Hitem3D MCP (hosted, Streamable HTTP, Basic auth)

Source: https://docs.hi3d.ai/en/mcp-tools (中文: https://docs.hi3d.ai/zh/mcp-tools). Endpoint
`https://mcp.hitem3d.ai/mcp`; header `Authorization: Basic base64(client_id:client_secret)`; "Currently
only Basic authentication is supported". The server exposes submit-task and query-task tools.
Make the header value once: `printf '%s' "$CLIENT_ID:$CLIENT_SECRET" | base64 | tr -d '\n'`.

**Cursor**, `~/.cursor/mcp.json` (the vendor's own example):
```json
{
  "mcpServers": {
    "hitem3d-mcp-server": {
      "url": "https://mcp.hitem3d.ai/mcp",
      "headers": {
        "Authorization": "Basic base64(client_id:client_secret)"
      }
    }
  }
}
```
To keep the secret out of the file, Cursor resolves `${env:NAME}` in `headers`
(https://cursor.com/docs/context/mcp): `"Authorization": "Basic ${env:HITEM3D_BASIC}"`.

**Claude Code** (format from https://code.claude.com/docs/en/mcp: `--transport http` plus `--header`;
a JSON entry with a `url` must also have `"type": "http"`):
```bash
claude mcp add --transport http hitem3d https://mcp.hitem3d.ai/mcp \
  --header "Authorization: Basic $HITEM3D_BASIC"
```
`.mcp.json` form (Claude Code expands `${VAR}`):
```json
{ "mcpServers": { "hitem3d": { "type": "http", "url": "https://mcp.hitem3d.ai/mcp",
  "headers": { "Authorization": "Basic ${HITEM3D_BASIC}" } } } }
```

**Codex**, `~/.codex/config.toml` (format from https://developers.openai.com/codex/mcp:
`env_http_headers` maps a header to an environment variable holding its full value):
```toml
[mcp_servers.hitem3d]
url = "https://mcp.hitem3d.ai/mcp"
env_http_headers = { "Authorization" = "HITEM3D_AUTH" }   # HITEM3D_AUTH="Basic <base64>"
```

## Tripo

- **Tripo CLI as an MCP server.** https://developers.tripo3d.com/en/docs/cli lists `tripo mcp` ("Run
  the CLI as an MCP server"), plus `tripo mesh decimate` and `tripo mesh uv`. Install
  `npm install -g tripo-cli`, sign in with `tripo login --region ov|cn` (or `TRIPO_API_KEY` +
  `TRIPO_REGION`), check with `tripo doctor`. Installing is free; generation spends credits. The docs
  also point Codex users to a "Tripo 3D Codex plugin". The docs give no client JSON, so these are the
  clients' documented stdio formats around that command:
  - Cursor `.cursor/mcp.json`: `{ "mcpServers": { "tripo": { "command": "tripo", "args": ["mcp"] } } }`
  - Claude Code: `claude mcp add --transport stdio tripo -- tripo mcp`
  - Codex: `codex mcp add tripo -- tripo mcp`
- **tripo-mcp** (https://github.com/VAST-AI-Research/tripo-mcp, MIT, "in alpha", drives the Tripo
  Blender addon; last push 2025-04-14). README config for Cursor / Claude Desktop:
  `{ "mcpServers": { "tripo-mcp": { "command": "uvx", "args": ["tripo-mcp"] } } }`.

## Hunyuan3D

- **Tencent CloudBase "Tencent Hunyuan 3D MCP"** template
  (https://docs.cloudbase.net/en/ai/mcp/develop/server-templates/cloudrun-mcp-hunyuan-3d): tools
  `submitHunyuanTo3DJob` (Prompt / ImageBase64 / ImageUrl) and `queryHunyuanTo3DJob` (JobId); needs
  `TENCENTCLOUD_SECRET_ID` and `TENCENTCLOUD_SECRET_KEY`; you deploy it on CloudBase. The page gives no
  client snippet or public URL, so we do not print one: once deployed, add its URL with the remote
  HTTP forms above. Billed by Tencent Cloud.
- **mcp-for-blender** (https://github.com/ahujasid/blender-mcp, MIT): drives Blender and lists
  "AI-generated 3D models via Meshy, Tripo, Hyper3D Rodin and Hunyuan3D". README configs:
  Claude Desktop / Cursor `{ "mcpServers": { "blender": { "command": "uvx", "args": ["mcp-for-blender"] } } }`,
  Claude Code `claude mcp add blender uvx mcp-for-blender`, Codex `codex mcp add blender -- uvx mcp-for-blender`.
  Its generators need each vendor's API key (or its paid "Premium" plan).

## Free route we measured / 我们实测的免费路线

No MCP, no account: TripoSR (MIT code and weights, https://github.com/VAST-AI-Research/TripoSR) on CPU.
Our run (8 CPU, no GPU, 15 GB RAM): 2 min 48 s for one image at marching-cubes 384 with a 2048 px
baked texture; peak RAM close to 13 GB (448 ran out of memory). Two local edits were needed on a box
without a C++ compiler and with little RAM, in `tools/triposr-cpu.patch` (apply on TripoSR commit
107cefd): scikit-image instead of torchmcubes, and density queried in 2M-point slabs. Wrap it as your
own MCP tool if you want the loop above fully local.
免账号的路线：TripoSR 跑 CPU，一张图 2 分 48 秒（marching cubes 384、2048 烘焙贴图），内存峰值约 13 GB。

## Licences that bite in this loop / 这个闭环里要注意的协议

- **Hi3D v1.0 (open weights)**: Hi3D Open License Agreement 1.0, re-read 2026-10-28 from
  https://github.com/hi3d-official/Hi3Dv1.0/blob/main/LICENSE. Commercial use permitted (2.1), including
  hosted services (2). Scale threshold: a Related Product (one that uses or contains Hi3D materials)
  above 200,000 MAU or USD 1,000,000 monthly revenue must notify OCEANO HK HOLDING LIMITED and apply
  for a separate licence within 60 days (5, 5.1), which may be refused (5.3). Products integrating Hi3D
  show "Powered by Hi3D 1.0" linked to http://hi3d.ai/ (7); "merely obtaining or using a generated 3D
  Output file does not, by itself, create the branding-display obligation" (7), and the licensor
  claims no ownership of outputs (9). The first-stage sample uses Hunyuan3D-2mini, which is **excluded**
  and keeps its own licence (10, Schedule 2). Hong Kong law, HKIAC arbitration (15).
- **Hitem3D hosted MCP**: a separate hosted product of the same company; its service terms govern, not
  the open licence. We did not review them.
- **Hunyuan3D**: Tencent Hunyuan Community License; not valid in the EU, UK and South Korea, and that
  covers outputs too (see `providers.md`).
- **TripoSR**: MIT. **Tripo hosted API / CLI**: Tripo's own terms (not reviewed).
