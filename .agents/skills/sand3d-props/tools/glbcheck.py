#!/usr/bin/env python3
"""glbcheck.py - validate a binary glTF 2.0 (.glb) file for game export.

Standard library only. Parses GLB header/JSON/BIN, walks the default scene,
counts triangles, computes world-space bounds from accessor min/max, collects
joint metadata from node extras, and runs a set of pass/fail checks.
"""

import argparse
import json
import math
import struct
import sys

GLB_MAGIC = b"glTF"
CHUNK_JSON = 0x4E4F534A  # 'JSON'
CHUNK_BIN = 0x004E4942   # 'BIN\0'


def fail(reason):
    print("FAIL not a GLB: %s" % reason)
    sys.exit(2)


def parse_glb(path):
    """Return (gltf_json_dict, bin_bytes). Exits 2 on malformed file."""
    try:
        with open(path, "rb") as f:
            data = f.read()
    except OSError as e:
        fail("cannot read file: %s" % e)
    if len(data) < 12:
        fail("file too short for header")
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    if magic != GLB_MAGIC:
        fail("bad magic %r" % magic)
    if version != 2:
        fail("unsupported version %d" % version)
    if length != len(data):
        fail("declared length %d != actual %d" % (length, len(data)))
    off = 12
    gltf = None
    binchunk = b""
    while off + 8 <= len(data):
        clen, ctype = struct.unpack_from("<II", data, off)
        off += 8
        if off + clen > len(data):
            fail("chunk overruns file")
        chunk = data[off:off + clen]
        off += clen
        if ctype == CHUNK_JSON and gltf is None:
            try:
                gltf = json.loads(chunk.decode("utf-8"))
            except (ValueError, UnicodeDecodeError) as e:
                fail("bad JSON chunk: %s" % e)
        elif ctype == CHUNK_BIN and not binchunk:
            binchunk = chunk
    if gltf is None:
        fail("no JSON chunk")
    return gltf, binchunk


def mat_identity():
    return [1.0, 0, 0, 0, 0, 1.0, 0, 0, 0, 0, 1.0, 0, 0, 0, 0, 1.0]


def mat_mul(a, b):
    """Column-major 4x4 multiply: result = a * b."""
    out = [0.0] * 16
    for c in range(4):
        for r in range(4):
            s = 0.0
            for k in range(4):
                s += a[k * 4 + r] * b[c * 4 + k]
            out[c * 4 + r] = s
    return out


def node_local_matrix(node):
    """Build local matrix from matrix or TRS (column-major)."""
    if "matrix" in node:
        return [float(x) for x in node["matrix"]]
    t = node.get("translation", [0.0, 0.0, 0.0])
    r = node.get("rotation", [0.0, 0.0, 0.0, 1.0])  # x,y,z,w
    s = node.get("scale", [1.0, 1.0, 1.0])
    x, y, z, w = r
    # Rotation matrix (column-major) from quaternion.
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z
    m = [
        (1 - 2 * (yy + zz)) * s[0], (2 * (xy + wz)) * s[0], (2 * (xz - wy)) * s[0], 0.0,
        (2 * (xy - wz)) * s[1], (1 - 2 * (xx + zz)) * s[1], (2 * (yz + wx)) * s[1], 0.0,
        (2 * (xz + wy)) * s[2], (2 * (yz - wx)) * s[2], (1 - 2 * (xx + yy)) * s[2], 0.0,
        t[0], t[1], t[2], 1.0,
    ]
    return m


def transform_point(m, p):
    x, y, z = p
    return (
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    )


def collect_joints(node, node_name):
    """Extract joint dicts from node extras. Returns list of tuples."""
    found = []
    extras = node.get("extras")
    if not isinstance(extras, dict):
        return found
    for key, val in extras.items():
        joints = None
        if isinstance(val, str):
            try:
                joints = json.loads(val)
            except ValueError:
                continue
        elif isinstance(val, list):
            joints = val
        elif isinstance(val, dict):
            joints = [val]
        if not isinstance(joints, list):
            continue
        for j in joints:
            # sand3d writes {"name", "type", "axis", "lower", "upper"} under extras.s3d_joint;
            # other exporters use "kind" and "range".
            kind = j.get("kind", j.get("type")) if isinstance(j, dict) else None
            if not isinstance(j, dict) or "name" not in j or kind is None:
                continue
            rng = j.get("range")
            if rng is None and "lower" in j and "upper" in j:
                rng = [j["lower"], j["upper"]]
            found.append((node_name, j.get("name"), kind, rng))
    return found


def main():
    ap = argparse.ArgumentParser(description="Check a binary glTF 2.0 file.")
    ap.add_argument("file")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--expect-joint", action="append", default=[])
    ap.add_argument("--max-tris", type=int)
    ap.add_argument("--size")
    ap.add_argument("--tol", type=float, default=0.02)
    ap.add_argument("--min-parts", type=int, default=1)
    args = ap.parse_args()

    gltf, _bin = parse_glb(args.file)
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    accessors = gltf.get("accessors", [])

    # Determine scene roots.
    scenes = gltf.get("scenes", [])
    scene_idx = gltf.get("scene", 0)
    if scenes and 0 <= scene_idx < len(scenes):
        roots = scenes[scene_idx].get("nodes", [])
    else:
        roots = list(range(len(nodes)))

    # Walk tree computing world matrices.
    world = {}  # node index -> world matrix
    order = []  # (node index, world matrix) in traversal order
    stack = [(i, mat_identity()) for i in reversed(roots)]
    while stack:
        idx, parent = stack.pop()
        if idx < 0 or idx >= len(nodes) or idx in world:
            continue
        node = nodes[idx]
        wm = mat_mul(parent, node_local_matrix(node))
        world[idx] = wm
        order.append((idx, wm))
        for child in reversed(node.get("children", [])):
            stack.append((child, wm))

    # Gather mesh stats.
    parts = 0
    tris = 0
    mesh_names = []
    joints = []
    bmin = [math.inf] * 3
    bmax = [-math.inf] * 3
    unnamed_mesh = False

    for idx, wm in order:
        node = nodes[idx]
        name = node.get("name")
        joints.extend(collect_joints(node, name))
        if "mesh" not in node:
            continue
        parts += 1
        if not name:
            unnamed_mesh = True
        mesh_names.append(name if name else "<unnamed node %d>" % idx)
        mesh = meshes[node["mesh"]]
        for prim in mesh.get("primitives", []):
            mode = prim.get("mode", 4)
            if mode != 4:
                continue
            if "indices" in prim:
                count = accessors[prim["indices"]].get("count", 0)
            else:
                pos_acc = prim.get("attributes", {}).get("POSITION")
                count = accessors[pos_acc].get("count", 0) if pos_acc is not None else 0
            tris += count // 3
            pos_acc = prim.get("attributes", {}).get("POSITION")
            if pos_acc is None:
                continue
            acc = accessors[pos_acc]
            amin = acc.get("min")
            amax = acc.get("max")
            if not amin or not amax:
                continue
            for cx in (amin[0], amax[0]):
                for cy in (amin[1], amax[1]):
                    for cz in (amin[2], amax[2]):
                        p = transform_point(wm, (cx, cy, cz))
                        for k in range(3):
                            bmin[k] = min(bmin[k], p[k])
                            bmax[k] = max(bmax[k], p[k])

    if parts == 0:
        size = [0.0, 0.0, 0.0]
    else:
        size = [bmax[k] - bmin[k] for k in range(3)]

    # glTF Y-up -> Z-up: width=X, depth=Z, height=Y.
    size_wdh = [size[0], size[2], size[1]]

    checks = []

    def add(ok, text):
        checks.append({"ok": bool(ok), "text": text})

    add(parts > 0 and parts >= args.min_parts,
        "has %d mesh parts" % parts)

    # Expected joints.
    for spec in args.expect_joint:
        if "=" in spec:
            jname, jkind = spec.split("=", 1)
        else:
            jname, jkind = spec, None
        match = any(j[1] == jname and (jkind is None or j[2] == jkind) for j in joints)
        label = "joint %s" % jname + (" kind=%s" % jkind if jkind else "")
        add(match, "found %s" % label)

    if args.max_tris is not None:
        add(tris <= args.max_tris,
            "triangles %d <= %d" % (tris, args.max_tris))

    if args.size:
        try:
            want = [float(v) for v in args.size.split(",")]
            if len(want) != 3:
                raise ValueError
        except ValueError:
            print("FAIL bad --size value: %r" % args.size)
            sys.exit(2)
        ok = True
        for k, axis in enumerate("WDH"):
            tol = max(args.tol * abs(want[k]), 0.002)
            if abs(size_wdh[k] - want[k]) > tol:
                ok = False
        add(ok, "size %.3f,%.3f,%.3f ~ %.3f,%.3f,%.3f" %
            (size_wdh[0], size_wdh[1], size_wdh[2], want[0], want[1], want[2]))

    add(not unnamed_mesh, "every mesh node has a name")

    all_ok = all(c["ok"] for c in checks)

    if args.json:
        out = {
            "parts": parts,
            "tris": tris,
            "size_m": [round(v, 6) for v in size_wdh],
            "meshes": mesh_names,
            "joints": [
                {"node": j[0], "name": j[1], "kind": j[2], "range": j[3]}
                for j in joints
            ],
            "checks": checks,
            "ok": all_ok,
        }
        print(json.dumps(out))
    else:
        print("parts: %d" % parts)
        print("triangles: %d" % tris)
        print("size (W,D,H) m: %.4f, %.4f, %.4f" % tuple(size_wdh))
        print("meshes: %s" % (", ".join(mesh_names) if mesh_names else "(none)"))
        if joints:
            for j in joints:
                rng = "" if j[3] is None else " range=%s" % (j[3],)
                print("joint: %s [%s]%s (node %s)" % (j[1], j[2], rng, j[0]))
        else:
            print("joints: (none)")
        for c in checks:
            print("%s %s" % ("PASS" if c["ok"] else "FAIL", c["text"]))

    sys.exit(0 if all_ok else 1)


if __name__ == "__main__":
    main()
