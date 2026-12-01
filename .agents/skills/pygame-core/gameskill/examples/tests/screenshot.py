"""Render one deterministic mid-play frame and save it to argv[1]."""
import os
import sys

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

from collections import defaultdict

import pygame  # noqa: E402
import game  # noqa: E402

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "screenshot.png")

g = game.Game(seed=3)
g.start_play()
keys = defaultdict(bool, {pygame.K_RIGHT: True, pygame.K_DOWN: True})  # like key.get_pressed(): unknown keys read False
for _ in range(30):
    g.update(1 / 60, keys)

surface = pygame.Surface((game.WIDTH, game.HEIGHT))
g.draw(surface)
pygame.image.save(surface, out)
print("SCREENSHOT saved")
