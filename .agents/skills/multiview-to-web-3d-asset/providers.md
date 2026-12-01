# Image-to-3D providers: facts checked 2026-10-28 / 图生 3D 服务（2026-10-28 核实）

The pipeline does not depend on any one provider: anything that outputs glb (or OBJ/FBX you convert)
works with `optimize-glb.mjs`. Licence terms change; re-read them before you ship.
本流程不绑定任何一家，只要能出 glb 就能接。协议会变，上线前请重新确认。

## Hi3D v1.0 (open release)
- Repo: https://github.com/hi3d-official/Hi3Dv1.0 (552 stars on 2026-10-28; README says released
  2026-10-23). Weights: https://huggingface.co/hi3d-official/Hi3Dv1.0
- What it is: **second-stage geometry refinement**. It refines a *coarse mesh* into high-resolution
  geometry, conditioned on a reference image. The README states: "Geometry only… No textures,
  materials, or vertex colors are generated", and output is normalised to unit radius. A coarse mesh
  must come from elsewhere; the demo's optional adapter uses Tencent Hunyuan3D-2 mini.
- Hardware per README: Linux, Python 3.10, NVIDIA GPU compute capability ≥ 8.0, CUDA 12.0–12.5; no
  CPU path; measured on a 96 GB H20.
- Licence: **Hi3D Open License Agreement Version 1.0** (custom, not OSI; licensor OCEANO HK HOLDING
  LIMITED, dated October 22, 2026). Re-read from the primary source on 2026-10-28:
  https://github.com/hi3d-official/Hi3Dv1.0/blob/main/LICENSE. From the LICENSE text:
  - Commercial use is permitted (Section 2.1), subject to Sections 5–8.
  - Scale threshold (Section 5): if a related product or service exceeds 200,000 monthly active users
    or reaches USD 1,000,000 monthly revenue, you must notify the licensor and apply for a separate
    written licence within sixty days (Section 5.1).
  - Branding (Section 7): products that *integrate* the Hi3D materials or a model derivative must show
    "Powered by Hi3D 1.0", linked to the official site where possible.
  - Outputs (Sections 7, 9): the licensor claims no ownership of outputs. Using, editing, selling or
    distributing a generated mesh that contains no Hi3D code or weights does not by itself trigger the
    branding, NOTICE or scale-licence duties. Third-party rights and the Acceptable Use Policy still apply.
  - Third-party parts (Hunyuan3D-2mini first stage, DINOv2, CLIP, TRELLIS etc.) are excluded
    (Section 10, Schedule 2) and keep their own licences.
  - Hosted services built on Hi3D are allowed (Section 2); distributing Hi3D files needs the licence
    text and a NOTICE file (Sections 4, 8.2). Hong Kong law, HKIAC arbitration (Section 15).
- In practice for a game: shipping only the generated glb files carries no Hi3D branding duty;
  running Hi3D inside your product or service does. If you used the Hunyuan coarse stage, the
  Hunyuan licence applies to that output too (below).

## Hitem3D hosted service and MCP (same company's hosted product)
- MCP endpoint per docs: `https://mcp.hitem3d.ai/mcp` (Streamable HTTP), Basic auth with
  `client_id:client_secret`. Docs: https://docs.hi3d.ai/en/mcp-tools
- The API list includes image-to-3D create/query task, relief, model split, multicolor and a
  "query balance" endpoint, i.e. a metered account. The docs' example asks for "a textured 3D model".
- We did not test the hosted service and did not review its terms of service; read them before use.
- Client configs for Cursor, Claude Code and Codex, and the agent loop: `mcp-loop.md`.
- Never paste the client secret into prompts or commit it; keep it in the MCP client config.

## Tencent Hunyuan3D 2.0 / 2.1
- Repos: https://github.com/Tencent-Hunyuan/Hunyuan3D-2 and https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1
- MCP: Tencent CloudBase "Tencent Hunyuan 3D MCP" template (deploy yourself, Tencent Cloud keys) and
  `mcp-for-blender`; see `mcp-loop.md`.
- Licence: Tencent Hunyuan 3D 2.0 / 2.1 Community License. Both headers say the licence **does not
  apply in the European Union, United Kingdom and South Korea**. Both texts also bar using the works
  **or their output** outside that territory, and require a separate licence from Tencent if the
  licensee's products had more than 1 million monthly active users on the version's release date.

## Tripo
- Open model TripoSR: https://github.com/VAST-AI-Research/TripoSR (MIT, 7,242 stars on 2026-10-28).
  We ran it on CPU for the real-output test (SKILL.md, "Real AI output"); free, no account.
- The hosted Tripo service, API and Tripo CLI (`tripo mcp` runs it as an MCP server) are separate
  products with their own terms and credits; not reviewed here. MCP setup: `mcp-loop.md`.

## Other routes
- Your own DCC model (Blender) exported as glb: same optimiser, same checklist.
- Photogrammetry scans: usually need retopology before this step; decimation alone keeps noise.

## Sidecar note template (`asset.json`)
```json
{ "asset": "ship_lantern", "provider": "<name>", "model": "<version>", "date": "2026-10-28",
  "licence": "<name + URL>", "references": ["front.png", "side.png", "back.png"],
  "optimised_with": "optimize-glb.mjs --preset web-prop", "triangles": 0, "bytes": 0 }
```
