"""pyxel skill checks on our own game (lantern_moth.py), through the pyxel-mcp
server the skill requires, started with the command SKILL.md gives:
  uvx --from 'pyxel-mcp>=1.3.1' pyxel-mcp
1. pyxel_info reports pyxel-mcp 1.3.1 or newer and the bundled examples;
2. validate passes our game and reports a broken copy;
3. run with scheduled input and a random_seed: idle, one lantern, the full win,
   a bat hit and the R restart; the same seed gives the same state and frame;
4. screen_image, diff_frames, read_image, read_palette and read_audio give
   facts we check (frame size, change ratio, moth pixels, three non-silent sounds).
Run: uv run --no-project --with mcp --with Pillow python tests/run_tests.py"""
import asyncio
import json
import os
import shutil
import wave
from pathlib import Path

from mcp import ClientSession
from mcp.client.stdio import StdioServerParameters, stdio_client

HERE = Path(__file__).resolve().parent
EX = HERE.parent
SKILL = HERE.parents[2] / "upstream"
GAME = str(EX / "lantern_moth.py")
OUT = EX / "out"
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok)
    failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""))


def route():
    """down to the low lantern, up-left to the first, right to the second"""
    ev, f = [], 1
    for btns, n in [(["KEY_DOWN"], 18), (["KEY_UP", "KEY_LEFT"], 30), (["KEY_UP"], 7), (["KEY_RIGHT"], 54), (["KEY_DOWN"], 6)]:
        ev.append({"frame": f, "buttons": btns})
        f += n
    ev.append({"frame": f, "buttons": []})
    return ev, f


ATTRS = ["x", "y", "lit_count", "state"]


def states(res):
    return [s["values"] for s in res["snapshots"] if s["kind"] == "state"]


def image(res, frame):
    return next(s for s in res["snapshots"] if s["kind"] == "screen_image" and s["frame"] == frame)


async def main():
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir()
    for ref in ("pyxel.md", "design.md", "strict-mode.md"):
        check(f"reference {ref} ships", (SKILL / "references" / ref).exists())
    env = {**os.environ, "SDL_VIDEODRIVER": "dummy", "SDL_AUDIODRIVER": "dummy"}
    params = StdioServerParameters(command="uvx", args=["--from", "pyxel-mcp>=1.3.1", "pyxel-mcp"], env=env)
    async with stdio_client(params) as (r, w):
        async with ClientSession(r, w) as s:
            await s.initialize()

            async def call(tool, **args):
                res = await s.call_tool(tool, args)
                return json.loads(res.content[0].text)

            names = {t.name for t in (await s.list_tools()).tools}
            want = {"run", "validate", "pyxel_info", "read_palette", "read_image", "read_tilemap", "read_audio", "diff_frames"}
            check("the server exposes the eight tools SKILL.md lists", want <= names, sorted(names))
            info = await call("pyxel_info")
            v = tuple(int(p) for p in info["pyxel_mcp_version"].split(".")[:3])
            check("pyxel_info: pyxel-mcp is 1.3.1 or newer", info["ok"] and v >= (1, 3, 1), f"pyxel-mcp {info['pyxel_mcp_version']}, pyxel {info['pyxel_version']}")
            check("pyxel_info lists bundled examples", len(info.get("examples", [])) >= 5, len(info.get("examples", [])))

            val = await call("validate", script=GAME)
            check("validate passes our game with no errors", val["ok"] and not val["errors"], val)
            bad = OUT / "broken.py"
            bad.write_text(Path(GAME).read_text().replace("def update(self):", "def update(self)"))
            vb = await call("validate", script=str(bad))
            check("validate reports the broken copy", not vb["ok"] or vb["errors"], json.dumps(vb)[:160])

            idle = await call("run", script=GAME, frames=60, random_seed=2, snapshots=[{"kind": "state", "frame": "end", "attrs": ATTRS}])
            sv = states(idle)[0]
            check("idle 60 frames: ok, no log output, the moth stays put", idle["ok"] and idle["exit_status"] == "ok" and not idle["log"] and (sv["x"], sv["y"], sv["lit_count"]) == (60.0, 44.0, 0), sv)

            one = await call("run", script=GAME, frames=30, random_seed=2, inputs=[{"frame": 1, "buttons": ["KEY_DOWN"]}, {"frame": 19, "buttons": []}],
                             snapshots=[{"kind": "state", "frame": "end", "attrs": ATTRS}])
            sv = states(one)[0]
            check("holding down 18 frames lights the low lantern", one["ok"] and sv["lit_count"] == 1 and sv["state"] == "play", sv)

            ev, f = route()
            wins = []
            for k in range(2):
                win = await call("run", script=GAME, frames=f + 30, random_seed=2, inputs=ev, until='state != "play"',
                                 snapshots=[{"kind": "state", "frame": "end", "attrs": ATTRS},
                                            {"kind": "screen_image", "frame": 0, "output": str(OUT / f"start{k}.png"), "scale": 2},
                                            {"kind": "screen_image", "frame": "end", "output": str(OUT / f"win{k}.png"), "scale": 2}])
                wins.append(win)
            sv = states(wins[0])[0]
            check("seed 2, scheduled route: all three lanterns lit and the game is won", wins[0]["ok"] and sv["state"] == "won" and sv["lit_count"] == 3, sv)
            check("until stops the run when the game ends", wins[0]["until_met"] is True and wins[0]["frame_count"] < f + 30, wins[0]["frame_count"])
            check("the same seed and input give the same state", states(wins[0]) == states(wins[1]))
            same = await call("diff_frames", frame_a=str(OUT / "win0.png"), frame_b=str(OUT / "win1.png"))
            check("diff_frames: the two win frames are identical", same.get("identical") is True and same.get("changed_pixels") == 0, same.get("changed_pixels"))
            diff = await call("diff_frames", frame_a=str(OUT / "start0.png"), frame_b=str(OUT / "win0.png"))
            check("diff_frames: the win frame differs from the first frame", diff.get("identical") is False and diff.get("changed_pixels", 0) > 0.02 * diff.get("total_pixels", 1), f"{diff.get('changed_pixels')} of {diff.get('total_pixels')} pixels")
            shot = image(wins[0], wins[0]["frame_count"] - 1)
            check("screen_image at scale 2 is 256x192", shot.get("size") == [256, 192], shot.get("size"))

            hit = await call("run", script=GAME, frames=f + 30, random_seed=1, inputs=ev, until='state != "play"', snapshots=[{"kind": "state", "frame": "end", "attrs": ATTRS}])
            sv = states(hit)[0]
            check("seed 1: the bat crosses the route and the moth is hit", hit["ok"] and sv["state"] == "hit" and sv["lit_count"] < 3, sv)
            n = hit["frame_count"]
            rs = await call("run", script=GAME, frames=n + 10, random_seed=1, inputs=ev[:2] + [{"frame": n + 2, "buttons": ["KEY_R"]}, {"frame": n + 3, "buttons": []}],
                            snapshots=[{"kind": "state", "frames": [n, n + 8], "attrs": ATTRS},
                                       {"kind": "screen_image", "frame": n, "output": str(OUT / "hit.png"), "scale": 2}])
            a, b = states(rs)[:2]
            check("R after a hit restarts: state play, no lanterns lit", a["state"] == "hit" and b["state"] == "play" and b["lit_count"] == 0, f"{a} -> {b}")

            img = await call("read_image", script=GAME, image=0, x=0, y=0, w=8, h=8, render_path=str(OUT / "moth.png"))
            flat = json.dumps(img)
            art = ["..7..7..", "...77...", ".a7aa7a.", "aa7777aa", "aa7777aa", ".a.77.a.", "...77...", "........"]
            want_px = [[0 if c == "." else int(c, 16) for c in row] for row in art]
            check("read_image: image bank 0 holds exactly the moth we drew in code", img.get("ok") and img.get("pixels") == want_px and (OUT / "moth.png").exists(), img.get("pixels", [])[:2])
            pal = await call("read_palette", script=GAME)
            check("read_palette reports the palette", pal.get("ok", True) and len(json.dumps(pal)) > 50)
            for slot, what in ((0, "lantern lit"), (1, "bat hit"), (2, "win")):
                wav = OUT / f"sound{slot}.wav"
                au = await call("read_audio", script=GAME, target={"sound": slot}, output_path=str(wav))
                ok = wav.exists()
                if ok:
                    with wave.open(str(wav)) as wf:
                        frames = wf.readframes(wf.getnframes())
                        dur = wf.getnframes() / wf.getframerate()
                    ok = dur > 0.1 and any(frames)
                check(f"read_audio: sound {slot} ({what}) renders a non-silent WAV", au.get("ok", True) and ok, json.dumps(au)[:160])
    print(f"RESULT {passed}/{passed + failed}")
    return failed == 0


raise SystemExit(0 if asyncio.run(main()) else 1)
