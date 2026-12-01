"""Plain-python test harness for game.py. Prints PASS/FAIL per check."""
import os
import sys

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

from collections import defaultdict

import pygame  # noqa: E402
import game  # noqa: E402

results = []


def check(name, fn):
    try:
        fn()
        results.append((name, True, ""))
        print(f"PASS {name}")
    except Exception as exc:  # noqa: BLE001
        results.append((name, False, str(exc)))
        print(f"FAIL {name}: {exc}")


def make_game():
    return game.Game(seed=1)


def test_init_state():
    g = make_game()
    assert g.state == game.TITLE
    assert g.screen.get_size() == (game.WIDTH, game.HEIGHT)


def test_start_play():
    g = make_game()
    g.start_play()
    assert g.state == game.PLAY
    assert len(g.fireflies) == 6


def park_fireflies(g):
    """Leave one firefly in a far corner: an empty group ends the round (GAME_OVER)."""
    g.fireflies.empty()
    fly = game.Firefly(20, game.HEIGHT - 20, g.rng)
    fly.vel.update(0, 0)  # parked: does not drift into the lantern
    g.fireflies.add(fly)
    g.all_sprites.add(fly)


def test_dt_independence():
    # Same distance at 30 fps vs 120 fps.
    g1 = make_game()
    g1.start_play()
    park_fireflies(g1)
    g1.lantern.pos.update(100, 100)
    keys = defaultdict(bool, {pygame.K_RIGHT: True})  # like key.get_pressed(): unknown keys read False
    for _ in range(30):
        g1.update(1 / 30, keys)
    x30 = g1.lantern.pos.x

    g2 = make_game()
    g2.start_play()
    park_fireflies(g2)
    g2.lantern.pos.update(100, 100)
    for _ in range(120):
        g2.update(1 / 120, keys)
    x120 = g2.lantern.pos.x
    assert abs(x30 - x120) < 1.0, (x30, x120)


def test_float_position_not_truncated():
    g = make_game()
    g.start_play()
    park_fireflies(g)
    g.lantern.pos.update(100.0, 100.0)
    keys = defaultdict(bool, {pygame.K_RIGHT: True})  # like key.get_pressed(): unknown keys read False
    g.update(0.001, keys)  # tiny step: 0.22 px
    assert g.lantern.pos.x > 100.0, g.lantern.pos.x


def test_dt_clamped():
    g = make_game()
    g.start_play()
    park_fireflies(g)
    g.lantern.pos.update(100, 100)
    keys = defaultdict(bool, {pygame.K_RIGHT: True})  # like key.get_pressed(): unknown keys read False
    g.update(10.0, keys)  # huge stall
    assert g.lantern.pos.x <= 100 + 220 * game.MAX_DT + 0.01


def test_diagonal_normalized():
    g = make_game()
    g.start_play()
    park_fireflies(g)
    g.lantern.pos.update(200, 200)
    keys = defaultdict(bool, {pygame.K_RIGHT: True, pygame.K_DOWN: True})  # like key.get_pressed(): unknown keys read False
    g.update(0.05, keys)
    dist = (g.lantern.pos - pygame.math.Vector2(200, 200)).length()
    assert abs(dist - 11.0) < 0.5, dist  # 220 px/s * 0.05 s, not 220 * 1.41


def test_quit_event_stops():
    g = make_game()
    g.handle_event(pygame.event.Event(pygame.QUIT))
    assert g.running is False


def test_posted_event_handled():
    g = make_game()
    pygame.event.post(pygame.event.Event(pygame.KEYDOWN, key=pygame.K_SPACE))
    for ev in pygame.event.get():
        g.handle_event(ev)
    assert g.state == game.PLAY


def test_mouse_starts():
    g = make_game()
    g.handle_event(pygame.event.Event(pygame.MOUSEBUTTONDOWN, button=1, pos=(10, 10)))
    assert g.state == game.PLAY


def test_collision_collects():
    g = make_game()
    g.start_play()
    g.fireflies.empty()
    fly = game.Firefly(g.lantern.pos.x, g.lantern.pos.y, g.rng)
    g.fireflies.add(fly)
    g.all_sprites.add(fly)
    g.update(0.0, defaultdict(bool))
    assert g.score == 1
    assert len(g.fireflies) == 0


def test_kill_removes_from_all_groups():
    g = make_game()
    g.start_play()
    fly = next(iter(g.fireflies))
    fly.kill()
    assert fly not in g.fireflies
    assert fly not in g.all_sprites


def test_game_over_when_empty():
    g = make_game()
    g.start_play()
    g.fireflies.empty()
    g.update(0.0, defaultdict(bool))
    assert g.state == game.GAME_OVER


def test_draw_returns_surface():
    g = make_game()
    g.start_play()
    surf = pygame.Surface((game.WIDTH, game.HEIGHT))
    g.draw(surf)
    assert surf.get_at((0, 0))[:3] == (14, 16, 30)


def test_run_max_frames():
    g = make_game()
    g.run(max_frames=3)
    assert g.running is True  # loop exited via max_frames, not QUIT


def test_seeded_determinism():
    a = make_game()
    b = make_game()
    fa = sorted((f.rect.center for f in a.fireflies))
    fb = sorted((f.rect.center for f in b.fireflies))
    assert fa == fb


def test_convert_alpha_used():
    g = make_game()
    assert g.lantern.image.get_flags() & pygame.SRCALPHA


def test_escape_quits():
    g = make_game()
    g.handle_event(pygame.event.Event(pygame.KEYDOWN, key=pygame.K_ESCAPE))
    assert g.running is False


for name, fn in [
    ("init_state", test_init_state),
    ("start_play", test_start_play),
    ("dt_independence", test_dt_independence),
    ("float_position_not_truncated", test_float_position_not_truncated),
    ("dt_clamped", test_dt_clamped),
    ("diagonal_normalized", test_diagonal_normalized),
    ("quit_event_stops", test_quit_event_stops),
    ("posted_event_handled", test_posted_event_handled),
    ("mouse_starts", test_mouse_starts),
    ("collision_collects", test_collision_collects),
    ("kill_removes_from_all_groups", test_kill_removes_from_all_groups),
    ("game_over_when_empty", test_game_over_when_empty),
    ("draw_returns_surface", test_draw_returns_surface),
    ("run_max_frames", test_run_max_frames),
    ("seeded_determinism", test_seeded_determinism),
    ("convert_alpha_used", test_convert_alpha_used),
    ("escape_quits", test_escape_quits),
]:
    check(name, fn)

failed = sum(1 for _, ok, _ in results if not ok)
sys.exit(1 if failed else 0)
