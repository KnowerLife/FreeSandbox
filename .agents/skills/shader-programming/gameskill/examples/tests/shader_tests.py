import os
import re
import sys
import tempfile
import subprocess
import numpy as np
from pathlib import Path

import moderngl

GLSLANG = os.environ.get("GLSLANG", "glslangValidator")

EX = Path(__file__).resolve().parent.parent
ROOT = EX.parent.parent
if (ROOT / "SKILL.md").exists():
    SKILL_DIR = ROOT
else:
    SKILL_DIR = ROOT / "upstream"

SKILL_MD = SKILL_DIR / "SKILL.md"
EFFECTS_MD = SKILL_DIR / "references" / "effects.md"

VERT_SRC = """#version 330
in vec2 in_pos;
out vec2 uv;
out vec2 screen_uv;
out vec3 world_normal;
out vec3 view_dir;
void main(){
    uv = in_pos*0.5+0.5;
    screen_uv = uv;
    vec2 p = in_pos;
    float r2 = dot(p,p);
    vec3 n = r2 < 1.0 ? vec3(p, sqrt(1.0-r2)) : vec3(normalize(p+1e-6), 0.0);
    world_normal = n;
    view_dir = vec3(0.0,0.0,1.0);
    gl_Position = vec4(in_pos,0.0,1.0);
}
"""

_ctx = None

def get_ctx():
    global _ctx
    if _ctx is None:
        _ctx = moderngl.create_standalone_context(backend="egl")
    return _ctx


def glslang(src, stage_ext):
    with tempfile.NamedTemporaryFile(suffix=stage_ext, delete=False) as f:
        f.write(src.encode())
        path = f.name
    try:
        proc = subprocess.run(
            [GLSLANG, path],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
        )
        return proc.returncode, proc.stdout.decode(errors="replace")
    finally:
        os.unlink(path)


def _grid(n=64):
    xs = np.linspace(-1.0, 1.0, n + 1, dtype="f4")
    verts = np.array([(x, y) for y in xs for x in xs], dtype="f4")
    idx = []
    for j in range(n):
        for i in range(n):
            k = j * (n + 1) + i
            idx += [k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1]
    return verts.tobytes(), np.array(idx, dtype="i4").tobytes()


GRID_VERTS, GRID_INDEX = _grid()


def render(frag_src, uniforms=None, textures=None, size=(64, 64)):
    uniforms = uniforms or {}
    textures = textures or {}
    ctx = get_ctx()
    prog = ctx.program(
        vertex_shader=VERT_SRC,
        fragment_shader="#version 330\n" + frag_src,
    )
    w, h = size
    fbo = ctx.framebuffer(
        color_attachments=[ctx.texture((w, h), 4)]
    )
    fbo.viewport = (0, 0, w, h)
    fbo.clear(0.0, 0.0, 0.0, 0.0)

    # A dense grid, not a 4-vertex quad: the vertex stage computes a sphere
    # normal per vertex, and the fresnel test needs it interpolated finely.
    vao = ctx.vertex_array(
        prog,
        [(ctx.buffer(GRID_VERTS), "2f", "in_pos")],
        index_buffer=ctx.buffer(GRID_INDEX),
    )

    tex_unit = 0
    for name, arr in textures.items():
        if name not in prog:
            continue
        arr = np.ascontiguousarray(arr)
        tex = ctx.texture((arr.shape[1], arr.shape[0]), 4, arr.tobytes())
        tex.filter = (moderngl.NEAREST, moderngl.NEAREST)
        tex.repeat_x = True
        tex.repeat_y = True
        tex.use(tex_unit)
        prog[name].value = tex_unit
        tex_unit += 1

    for name, val in uniforms.items():
        if name in prog:
            prog[name].value = val

    fbo.use()
    vao.render(moderngl.TRIANGLES)
    data = fbo.read(components=4)
    arr = np.frombuffer(data, dtype=np.uint8).reshape(h, w, 4)
    # row 0 = top after flipud
    return np.flipud(arr).copy()


def extract_glsl_blocks():
    blocks = []
    for md in (SKILL_MD, EFFECTS_MD):
        if not md.exists():
            continue
        text = md.read_text(encoding="utf-8")
        for m in re.finditer(r"```glsl\s*\n(.*?)```", text, re.DOTALL):
            blocks.append(m.group(1).strip())
    return blocks


def identify_blocks(blocks):
    ids = {
        "tint": "uniform vec4 tint",
        "scroll": "scroll_speed",
        "dissolve": "noise_tex",
        "fresnel": "rim_color",
        "outline": "outline_color",
        "vignette": "uniform float radius",
        "grade": "saturation",
    }
    found = {}
    for block in blocks:
        for name, needle in ids.items():
            if name not in found and needle in block:
                found[name] = block
    return found


def solid_tex(color, size=(64, 64)):
    arr = np.zeros((size[0], size[1], 4), dtype=np.uint8)
    arr[:, :] = color
    return arr


def gradient_tex():
    arr = np.zeros((64, 64, 4), dtype=np.uint8)
    for c in range(64):
        v = round(c / 63 * 255)
        arr[:, c] = (v, v, v, 255)
    return arr


def checker_tex():
    arr = np.zeros((64, 64, 4), dtype=np.uint8)
    for r in range(64):
        for c in range(64):
            v = 255 if ((r // 8) + (c // 8)) % 2 == 0 else 0
            arr[r, c] = (v, v, v, 255)
    return arr


def run_checks():
    results = []
    blocks = extract_glsl_blocks()
    found = identify_blocks(blocks)

    # Check 1
    required = ["tint", "scroll", "dissolve", "fresnel", "outline", "vignette", "grade"]
    missing = [r for r in required if r not in found]
    if missing:
        results.append(("all seven snippets found", False, f"missing: {missing}"))
    else:
        results.append(("all seven snippets found", True, ""))

    # Check 2
    glslang_ok = True
    glslang_detail = ""
    for name, block in found.items():
        rc, out = glslang("#version 330\n" + block, ".frag")
        if rc != 0:
            glslang_ok = False
            glslang_detail += f"{name}: {out[:200]}; "
    results.append(("each snippet passes glslangValidator as #version 330", glslang_ok, glslang_detail))

    # Check 3
    es_ok = True
    es_detail = ""
    for name in ("dissolve", "vignette"):
        block = found[name]
        rc, out = glslang("#version 300 es\nprecision highp float;\n" + block, ".frag")
        if rc == 0 or "cannot initialize this type of qualifier" not in out:
            es_ok = False
            es_detail += f"{name} reject failed rc={rc} out={out[:200]}; "
        fixed = re.sub(r"(uniform\s+float\s+\w+)\s*=\s*[^;]+;", r"\1;", block)
        rc2, out2 = glslang("#version 300 es\nprecision highp float;\n" + fixed, ".frag")
        if rc2 != 0:
            es_ok = False
            es_detail += f"{name} fixed failed rc={rc2} out={out2[:200]}; "
    results.append(("GLSL ES 3.00 rejects uniform initializers, as the skill warns", es_ok, es_detail))

    # Check 4
    try:
        tex = solid_tex((200, 100, 50, 255))
        out = render(found["tint"], uniforms={"tint": (1.0, 0.5, 0.0, 1.0)}, textures={"tex": tex})
        px = out[32, 32].astype(int)
        ok = all(abs(px[i] - [200, 50, 0, 255][i]) <= 2 for i in range(4))
        results.append(("tint multiplies", ok, f"got {px}" if not ok else ""))
    except Exception as e:
        results.append(("tint multiplies", False, str(e)))

    # Check 5
    try:
        tex = np.zeros((64, 64, 4), dtype=np.uint8)
        for c in range(64):
            tex[:, c] = (c * 4, 0, 0, 255)
        out1 = render(found["scroll"], uniforms={"scroll_speed": (0.25, 0.0), "time": 1.0}, textures={"tex": tex})
        out5 = render(found["scroll"], uniforms={"scroll_speed": (0.25, 0.0), "time": 5.0}, textures={"tex": tex})
        col0 = out1[32, 0, 0]
        expected = 16 * 4
        ok1 = abs(int(col0) - expected) <= 4
        diff = np.max(np.abs(out1.astype(int) - out5.astype(int)))
        ok2 = diff <= 4
        ok = ok1 and ok2
        results.append(("scroll wraps with fract and depends only on time", ok, f"col0={col0} expected={expected} diff={diff}" if not ok else ""))
    except Exception as e:
        results.append(("scroll wraps with fract and depends only on time", False, str(e)))

    # Check 6
    try:
        tex = solid_tex((255, 255, 255, 255))
        noise = gradient_tex()
        out = render(
            found["dissolve"],
            uniforms={"amount": 0.0, "edge": 0.05, "edge_color": (1.0, 0.0, 0.0, 1.0)},
            textures={"tex": tex, "noise_tex": noise},
        )
        ok = np.all(np.abs(out.astype(int) - 255) <= 2)
        results.append(("dissolve amount 0 shows the sprite with no edge specks", ok, "" if ok else f"min={out.min()} max={out.max()}"))
    except Exception as e:
        results.append(("dissolve amount 0 shows the sprite with no edge specks", False, str(e)))

    # Check 7
    try:
        tex = solid_tex((255, 255, 255, 255))
        noise = gradient_tex()
        out = render(
            found["dissolve"],
            uniforms={"amount": 1.0, "edge": 0.05, "edge_color": (1.0, 0.0, 0.0, 1.0)},
            textures={"tex": tex, "noise_tex": noise},
        )
        ok = np.all(out[:, :, 3] == 0)
        results.append(("dissolve amount 1 discards everything", ok, "" if ok else f"nonzero alpha count={(out[:,:,3]!=0).sum()}"))
    except Exception as e:
        results.append(("dissolve amount 1 discards everything", False, str(e)))

    # Check 7b: why the amount >= 1.0 guard (GameSkill patch, see CHANGES.md) is needed
    try:
        e = np.float32(0.05)
        cut = np.float32(1.0) * (np.float32(1.0) + e) - e
        ok = cut < np.float32(1.0) and "amount >= 1.0" in found["dissolve"]
        results.append(("float32 rounds cut to %r at amount 1, so the snippet also discards when amount >= 1" % float(cut), ok,
                        "" if ok else "guard missing from the dissolve snippet"))
    except Exception as ex:
        results.append(("float32 cut at amount 1", False, str(ex)))

    # Check 8
    try:
        tex = solid_tex((255, 255, 255, 255))
        noise = gradient_tex()
        out = render(
            found["dissolve"],
            uniforms={"amount": 0.5, "edge": 0.05, "edge_color": (1.0, 0.0, 0.0, 1.0)},
            textures={"tex": tex, "noise_tex": noise},
        )
        cut = 0.5 * 1.05 - 0.05  # 0.475
        band_cols = []
        ok = True
        detail = ""
        for c in range(64):
            noise_val = round(c / 63 * 255) / 255  # what the 8-bit texture holds
            if noise_val <= cut:
                if out[32, c, 3] != 0:
                    ok = False
                    detail = f"col {c} noise {noise_val:.3f} <= cut {cut:.3f} but alpha {out[32,c,3]}"
                    break
            elif noise_val > cut + 0.05 + 0.02:
                px = out[32, c]
                if not (px[0] > 240 and px[1] > 240 and px[2] > 240):
                    ok = False
                    detail = f"col {c} noise {noise_val:.3f} should be white but {px}"
                    break
            else:
                # inside the band: mix(edge_color, white, smoothstep(cut, cut + edge, n))
                t = min(max((noise_val - cut) / 0.05, 0.0), 1.0)
                e = t * t * (3 - 2 * t)
                want = (255, 255 * e, 255 * e)
                px = out[32, c]
                if any(abs(int(px[i]) - want[i]) > 3 for i in range(3)):
                    ok = False
                    detail = f"col {c} noise {noise_val:.3f} want {want} got {px}"
                    break
                band_cols.append(c)
        if ok and not (band_cols and out[32, band_cols[0], 1] < 100):
            ok, detail = False, f"no red edge at the first visible column (band {band_cols})"
        results.append(("dissolve edge band glows at the boundary", ok, detail))
    except Exception as e:
        results.append(("dissolve edge band glows at the boundary", False, str(e)))

    # Check 9
    try:
        tex = solid_tex((255, 255, 255, 255))
        out = render(found["fresnel"], uniforms={"power": 3.0, "rim_color": (1.0, 1.0, 1.0)}, textures={"tex": tex})
        center = out[32, 32, 0]
        rim_x = 32 + int(0.95 * 32)
        rim = out[32, rim_x, 0]
        # analytic rim at that pixel centre: (1 - n.z)^power with n.z = sqrt(1 - x^2)
        x = (rim_x + 0.5) / 32 - 1.0
        want = 255 * (1 - (1 - x * x) ** 0.5) ** 3
        ok = center < 5 and abs(int(rim) - want) <= 8 and rim > 60
        detail = f"center={center} rim={rim} want~{want:.0f}"
        if ok:
            prev = -1
            for i in range(32, rim_x + 1):
                v = int(out[32, i, 0])
                if v < prev - 1:
                    ok = False
                    detail = f"not monotonic at col {i}: {prev} -> {v}"
                    break
                prev = v
        results.append(("fresnel rim peaks at the silhouette", ok, detail))
    except Exception as e:
        results.append(("fresnel rim peaks at the silhouette", False, str(e)))

    # Check 10
    try:
        tex = np.zeros((64, 64, 4), dtype=np.uint8)
        tex[24:40, 24:40] = (255, 255, 255, 255)
        out = render(
            found["outline"],
            uniforms={"texel_size": (1.0 / 64, 1.0 / 64), "outline_color": (0.0, 1.0, 0.0, 1.0)},
            textures={"tex": tex},
        )
        inside = out[32, 32]
        top_edge = out[23, 32]
        far = out[10, 32]
        corner = out[23, 23]
        ok = (
            np.all(np.abs(inside.astype(int) - [255, 255, 255, 255]) <= 2)
            and np.all(np.abs(top_edge.astype(int) - [0, 255, 0, 255]) <= 2)
            and far[3] == 0
            and corner[3] == 0
        )
        detail = "" if ok else f"inside={inside} top_edge={top_edge} far={far} corner={corner}"
        results.append(("outline draws only on the border", ok, detail))
    except Exception as e:
        results.append(("outline draws only on the border", False, str(e)))

    # Check 11
    try:
        tex = solid_tex((200, 200, 200, 255))
        out = render(
            found["vignette"],
            uniforms={"strength": 0.6, "radius": 0.75},
            textures={"screen_tex": tex},
        )
        def expected(row, col):
            # the same maths on the CPU at the pixel centre (uv = (col+0.5)/64)
            u, v = (col + 0.5) / 64, (row + 0.5) / 64
            d = ((u - 0.5) ** 2 + (v - 0.5) ** 2) ** 0.5
            t = min(max((d - 0.375) / (0.75 - 0.375), 0.0), 1.0)
            vig = 1.0 - t * t * (3 - 2 * t)
            return 200 * ((1 - 0.6) + 0.6 * vig)
        center = out[32, 32, 0]
        corner = out[0, 0, 0]
        # col 41 is ~0.3 from the centre, inside radius*0.5: untouched
        near = out[32, 41, 0]
        ok = (abs(int(center) - 200) <= 3 and abs(int(near) - 200) <= 3
              and abs(int(corner) - expected(0, 0)) <= 3 and corner < 100)
        detail = "" if ok else f"center={center} corner={corner} (expected {expected(0, 0):.1f}) near={near}"
        results.append(("vignette darkens edges, centre untouched", ok, detail))
    except Exception as e:
        results.append(("vignette darkens edges, centre untouched", False, str(e)))

    # Check 12
    try:
        tex = solid_tex((200, 100, 50, 255))
        out1 = render(
            found["grade"],
            uniforms={"brightness": 0.0, "contrast": 1.0, "saturation": 1.0},
            textures={"screen_tex": tex},
        )
        px1 = out1[32, 32].astype(int)
        ok1 = all(abs(px1[i] - [200, 100, 50, 255][i]) <= 2 for i in range(4))
        out0 = render(
            found["grade"],
            uniforms={"brightness": 0.0, "contrast": 1.0, "saturation": 0.0},
            textures={"screen_tex": tex},
        )
        px0 = out0[32, 32].astype(int)
        grey = 255 * (0.2126 * 200 / 255 + 0.7152 * 100 / 255 + 0.0722 * 50 / 255)
        ok2 = all(abs(px0[i] - grey) <= 2 for i in range(3))
        ok = ok1 and ok2
        detail = "" if ok else f"identity={px1} grey={px0} expected_grey={grey:.1f}"
        results.append(("colour grade: identity settings leave colour unchanged; saturation 0 gives Rec.709 grey", ok, detail))
    except Exception as e:
        results.append(("colour grade: identity settings leave colour unchanged; saturation 0 gives Rec.709 grey", False, str(e)))

    # Check 13
    safe = True
    detail = ""
    for block in blocks:
        for m in re.finditer(r"smoothstep\(\s*([0-9.]+)\s*,\s*([0-9.]+)", block):
            a, b = float(m.group(1)), float(m.group(2))
            if a >= b:
                safe = False
                detail += f"smoothstep({a},{b}); "
    if "1.0 - smoothstep(" not in found["vignette"]:
        safe = False
        detail += "vignette missing 1.0 - smoothstep("
    results.append(("reversed smoothstep form is written safely", safe, detail))

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    for name, ok, d in results:
        if ok:
            print(f"PASS {name}")
        else:
            print(f"FAIL {name}: {d}")
    print(f"RESULT {passed}/{total}")
    if passed < total:
        sys.exit(1)


if __name__ == "__main__":
    run_checks()
