#!/usr/bin/env python3
import json
import os
import socket
import subprocess
import sys
import time

EXAMPLES_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GODOT = os.environ.get("GODOT", "godot")


def free_port() -> int:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def run_process(args, timeout=30.0):
    proc = subprocess.Popen(
        args,
        cwd=EXAMPLES_DIR,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    try:
        out, _ = proc.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        proc.kill()
        out, _ = proc.communicate()
        return proc.returncode, out + "\n[TIMEOUT]"
    return proc.returncode, out


def parse_state(out: str):
    for line in out.splitlines():
        if line.startswith("STATE "):
            try:
                return json.loads(line[len("STATE "):])
            except json.JSONDecodeError:
                return None
    return None


def main():
    shot_path = sys.argv[1] if len(sys.argv) > 1 else None
    port = free_port()
    failures = []

    def check(name, cond, detail=""):
        if cond:
            print(f"PASS {name}")
        else:
            print(f"FAIL {name}: {detail}")
            failures.append(name)

    # every peer prints STATE at this wall-clock moment (all still connected,
    # the leaver already gone); they quit a little later
    snap = time.time() + 5.5
    server_args = [
        GODOT, "--headless", "--path", EXAMPLES_DIR, "--",
        f"role=server", f"port={port}", "run_for=8", f"snap_unix={snap}",
    ]
    server_proc = subprocess.Popen(
        server_args,
        cwd=EXAMPLES_DIR,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    time.sleep(0.5)

    client_specs = [
        ("mover", 7, "relay-ok"),
        ("idle", 7, "relay-ok"),
        ("leaver", 7, "relay-ok"),
        ("badtoken", 3, "wrong"),
    ]
    client_procs = []
    for name, run_for, tok in client_specs:
        args = [
            GODOT, "--headless", "--path", EXAMPLES_DIR, "--",
            "role=client", f"port={port}", f"token={tok}",
            f"script={name}", f"run_for={run_for}",
        ] + ([f"snap_unix={snap}"] if name in ("mover", "idle") else [])
        client_procs.append((name, subprocess.Popen(
            args,
            cwd=EXAMPLES_DIR,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )))
        time.sleep(0.3)

    server_out = ""
    try:
        server_out, _ = server_proc.communicate(timeout=30)
    except subprocess.TimeoutExpired:
        server_proc.kill()
        server_out, _ = server_proc.communicate()

    client_outs = {}
    for name, proc in client_procs:
        try:
            out, _ = proc.communicate(timeout=30)
        except subprocess.TimeoutExpired:
            proc.kill()
            out, _ = proc.communicate()
        client_outs[name] = out

    server_state = parse_state(server_out)
    mover_state = parse_state(client_outs.get("mover", ""))
    idle_state = parse_state(client_outs.get("idle", ""))
    leaver_state = parse_state(client_outs.get("leaver", ""))
    badtoken_state = parse_state(client_outs.get("badtoken", ""))

    if server_state is None:
        print("FAIL server hosts and 3 clients authenticate: no server STATE")
        sys.exit(1)

    server_log = server_state.get("log", {})
    server_players = server_state.get("players", {})
    server_sparks = server_state.get("sparks", [])

    # node names (dict keys) are strings; ids in logs and sparks are ints
    # the id logged at connect time (after leaving, get_unique_id() is 1 again)
    my = lambda st: st.get("log", {}).get("my_id") if st else None
    mover_n, idle_n, leaver_n = my(mover_state), my(idle_state), my(leaver_state)
    mover_id, idle_id, leaver_id = (str(x) if x else None for x in (mover_n, idle_n, leaver_n))

    check(
        "server hosts and 3 clients authenticate",
        len(server_log.get("peers", [])) >= 3
        and bool(mover_state and mover_state.get("log", {}).get("connected"))
        and bool(idle_state and idle_state.get("log", {}).get("connected"))
        and bool(leaver_state and leaver_state.get("log", {}).get("connected")),
        f"peers={server_log.get('peers')} mover={mover_state} idle={idle_state} leaver={leaver_state}",
    )

    check(
        "bad token is refused by the auth handshake",
        badtoken_state is not None
        and not badtoken_state.get("log", {}).get("connected")
        and server_log.get("auth_failed", 0) >= 1,
        f"badtoken={badtoken_state} auth_failed={server_log.get('auth_failed')}",
    )

    check(
        "each player node is named after its peer and owned by it",
        all(str(v.get("authority")) == k for k, v in server_players.items()),
        f"players={server_players}",
    )

    check(
        "player nodes are spawned on every client",
        mover_state is not None
        and idle_state is not None
        and mover_id in mover_state.get("players", {})
        and idle_id in mover_state.get("players", {})
        and mover_id in idle_state.get("players", {})
        and idle_id in idle_state.get("players", {}),
        f"mover={mover_state} idle={idle_state}",
    )

    mover_server_player = server_players.get(str(mover_id), {}) if mover_id else {}
    mover_start_x = mover_state.get("log", {}).get("start_x", 0.0) if mover_state else 0.0
    expected_x = mover_start_x + 15 * 6 + 20
    mover_x = mover_server_player.get("pos", [0, 0])[0]
    check(
        "the owner moves its avatar and the server sees it",
        abs(mover_x - expected_x) <= 2.0,
        f"mover_x={mover_x} expected={expected_x} start={mover_start_x}",
    )

    clamped = mover_state.get("log", {}).get("clamped_step", 0.0) if mover_state else 0.0
    check(
        "a 500 px move is clamped to 20 px",
        abs(clamped - 20.0) <= 0.01,
        f"clamped_step={clamped}",
    )

    other_move = mover_state.get("log", {}).get("other_move_result") if mover_state else None
    check(
        "a peer cannot move another peer's avatar",
        other_move is False,
        f"other_move_result={other_move}",
    )

    mover_sparks = [s for s in server_sparks if s.get("owner") == mover_n]
    check(
        "fire runs on the server; the second shot inside the cooldown is rejected",
        server_log.get("cooldown_rejects", 0) >= 1 and len(mover_sparks) == 1,
        f"cooldown_rejects={server_log.get('cooldown_rejects')} mover_sparks={mover_sparks}",
    )

    idle_sparks = [s for s in server_sparks if s.get("owner") == idle_n]
    check(
        "a peer cannot fire someone else's avatar",
        server_log.get("owner_mismatch", 0) >= 1 and len(idle_sparks) == 0,
        f"owner_mismatch={server_log.get('owner_mismatch')} idle_sparks={idle_sparks}",
    )

    mover_spark_count = len(mover_state.get("sparks", [])) if mover_state else -1
    idle_spark_count = len(idle_state.get("sparks", [])) if idle_state else -1
    check(
        "the spark is replicated to every client",
        mover_spark_count == len(server_sparks) == 1 and idle_spark_count == len(server_sparks) == 1,
        f"server={len(server_sparks)} mover={mover_spark_count} idle={idle_spark_count}",
    )

    mover_score_server = mover_server_player.get("score", -1)
    mover_score_mover = mover_state.get("players", {}).get(str(mover_id), {}).get("score", -1) if mover_state else -1
    mover_score_idle = idle_state.get("players", {}).get(str(mover_id), {}).get("score", -1) if idle_state else -1
    check(
        "score comes from the server's award, replicated by the synchronizer",
        mover_score_server == 1 and mover_score_mover == 1 and mover_score_idle == 1,
        f"server={mover_score_server} mover={mover_score_mover} idle={mover_score_idle}",
    )

    mover_ignored = mover_state.get("players", {}).get(str(mover_id), {}).get("ignored_awards", 0) if mover_state else 0
    mover_ignored_idle = idle_state.get("players", {}).get(str(mover_id), {}).get("ignored_awards", 0) if idle_state else 0
    check(
        "an award not sent by the server is ignored",
        mover_score_server == 1 and (mover_ignored >= 1 or mover_ignored_idle >= 1),
        f"score={mover_score_server} ignored_mover={mover_ignored} ignored_idle={mover_ignored_idle}",
    )

    mover_pos_server = mover_server_player.get("pos", [0, 0])
    mover_pos_idle = idle_state.get("players", {}).get(str(mover_id), {}).get("pos", [0, 0]) if idle_state else [0, 0]
    check(
        "positions agree across peers",
        abs(mover_pos_server[0] - mover_pos_idle[0]) <= 2.0
        and abs(mover_pos_server[1] - mover_pos_idle[1]) <= 2.0,
        f"server={mover_pos_server} idle={mover_pos_idle}",
    )

    leaver_gone_server = str(leaver_id) not in server_players if leaver_id else False
    leaver_gone_idle = str(leaver_id) not in idle_state.get("players", {}) if idle_state and leaver_id else False
    check(
        "a leaving peer is despawned everywhere",
        leaver_gone_server and leaver_gone_idle and leaver_n in server_log.get("disconnected", []),
        f"server_players={server_players} idle_players={idle_state.get('players') if idle_state else None} disconnected={server_log.get('disconnected')}",
    )

    if shot_path:
        port2 = free_port()
        shot_abs = os.path.abspath(shot_path)
        # mover connects, steps and fires; the windowed idle client grabs the
        # frame at snap2 while everyone is still connected and the spark flies
        snap2 = time.time() + 4.2
        server2 = subprocess.Popen(
            [GODOT, "--headless", "--path", EXAMPLES_DIR, "--",
             f"role=server", f"port={port2}", "run_for=8"],
            cwd=EXAMPLES_DIR,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        time.sleep(0.5)
        mover2 = subprocess.Popen(
            [GODOT, "--headless", "--path", EXAMPLES_DIR, "--",
             "role=client", f"port={port2}", "token=relay-ok",
             "script=mover", "run_for=7"],
            cwd=EXAMPLES_DIR,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        time.sleep(0.3)
        idle2 = subprocess.Popen(
            [GODOT, "--rendering-driver", "opengl3", "--path", EXAMPLES_DIR, "--",
             "role=client", f"port={port2}", "token=relay-ok",
             "script=idle", "run_for=7", f"shot={shot_abs}", f"snap_unix={snap2}"],
            cwd=EXAMPLES_DIR,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        try:
            server2.communicate(timeout=30)
        except subprocess.TimeoutExpired:
            server2.kill()
            server2.communicate()
        try:
            mover2.communicate(timeout=30)
        except subprocess.TimeoutExpired:
            mover2.kill()
            mover2.communicate()
        try:
            idle2.communicate(timeout=30)
        except subprocess.TimeoutExpired:
            idle2.kill()
            idle2.communicate()
        if os.path.exists(shot_abs):
            print(f"PASS screenshot saved: {shot_abs}")
        else:
            print(f"FAIL screenshot saved: {shot_abs} not found")
            failures.append("screenshot saved")

    if failures:
        print(f"FAILURES: {failures}")
        sys.exit(1)
    print("ALL CHECKS PASSED")


if __name__ == "__main__":
    main()
