"""Lantern & Fireflies: a tiny pygame-ce game proving the pygame-core patterns.

Headless-safe: the Game class can be driven by tests without a real display.
"""
import os
import random

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

import pygame

WIDTH, HEIGHT = 640, 360
FPS = 60
MAX_DT = 0.05  # clamp huge dt after a stall (pitfall: tunneling/jumps)

TITLE, PLAY, GAME_OVER = "title", "play", "game_over"


class Lantern(pygame.sprite.Sprite):
    """Player: a glowing lantern moved with the arrow keys / WASD."""

    def __init__(self, x, y):
        super().__init__()
        self.image = pygame.Surface((28, 28), pygame.SRCALPHA)
        pygame.draw.circle(self.image, (255, 210, 90), (14, 14), 12)
        pygame.draw.circle(self.image, (255, 255, 220), (14, 14), 5)
        self.image = self.image.convert_alpha()
        self.rect = self.image.get_rect(center=(x, y))
        # Float position kept separate from the integer rect (pitfall: sub-pixel snap).
        self.pos = pygame.math.Vector2(x, y)
        self.speed = 220  # pixels per second

    def update(self, dt, keys=None):
        if keys is None:
            keys = pygame.key.get_pressed()
        direction = pygame.math.Vector2(
            keys[pygame.K_RIGHT] - keys[pygame.K_LEFT],
            keys[pygame.K_DOWN] - keys[pygame.K_UP],
        )
        if direction.length_squared() > 0:
            direction = direction.normalize()  # equal speed on diagonals
        self.pos += direction * self.speed * dt
        self.pos.x = max(14, min(WIDTH - 14, self.pos.x))
        self.pos.y = max(14, min(HEIGHT - 14, self.pos.y))
        self.rect.center = (round(self.pos.x), round(self.pos.y))


class Firefly(pygame.sprite.Sprite):
    """Collectible: a small drifting dot."""

    def __init__(self, x, y, rng):
        super().__init__()
        self.image = pygame.Surface((12, 12), pygame.SRCALPHA)
        pygame.draw.circle(self.image, (150, 255, 120), (6, 6), 5)
        self.image = self.image.convert_alpha()
        self.rect = self.image.get_rect(center=(x, y))
        self.pos = pygame.math.Vector2(x, y)
        self.vel = pygame.math.Vector2(rng.uniform(-40, 40), rng.uniform(-40, 40))

    def update(self, dt, keys=None):
        self.pos += self.vel * dt
        if not (6 <= self.pos.x <= WIDTH - 6):
            self.vel.x *= -1
            self.pos.x = max(6, min(WIDTH - 6, self.pos.x))
        if not (6 <= self.pos.y <= HEIGHT - 6):
            self.vel.y *= -1
            self.pos.y = max(6, min(HEIGHT - 6, self.pos.y))
        self.rect.center = (round(self.pos.x), round(self.pos.y))


class Game:
    def __init__(self, seed=0):
        pygame.init()
        self.screen = pygame.display.set_mode((WIDTH, HEIGHT))
        pygame.display.set_caption("Lantern & Fireflies")
        self.clock = pygame.time.Clock()
        self.rng = random.Random(seed)
        self.font = pygame.font.Font(None, 28)
        self.state = TITLE
        self.running = True
        self.score = 0
        self.lantern = Lantern(WIDTH // 2, HEIGHT // 2)
        self.fireflies = pygame.sprite.Group()
        self.all_sprites = pygame.sprite.Group(self.lantern)
        self.spawn_fireflies(6)

    def spawn_fireflies(self, n):
        for _ in range(n):
            x = self.rng.randint(30, WIDTH - 30)
            y = self.rng.randint(30, HEIGHT - 30)
            fly = Firefly(x, y, self.rng)
            self.fireflies.add(fly)
            self.all_sprites.add(fly)

    def start_play(self):
        self.state = PLAY
        self.score = 0
        self.fireflies.empty()
        self.all_sprites.empty()
        self.all_sprites.add(self.lantern)
        self.lantern.pos.update(WIDTH // 2, HEIGHT // 2)
        self.lantern.rect.center = (WIDTH // 2, HEIGHT // 2)
        self.spawn_fireflies(6)

    def handle_event(self, event):
        if event.type == pygame.QUIT:
            self.running = False
        elif event.type == pygame.KEYDOWN:
            if event.key == pygame.K_ESCAPE:
                self.running = False
            elif event.key in (pygame.K_SPACE, pygame.K_RETURN):
                if self.state in (TITLE, GAME_OVER):
                    self.start_play()
        elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
            if self.state in (TITLE, GAME_OVER):
                self.start_play()

    def update(self, dt, keys=None):
        dt = min(dt, MAX_DT)  # clamp stalls
        if self.state != PLAY:
            return
        self.lantern.update(dt, keys)
        self.fireflies.update(dt, keys)
        # Sprite vs group collision; dokill=True removes collected fireflies.
        collected = pygame.sprite.spritecollide(self.lantern, self.fireflies, True)
        self.score += len(collected)
        if not self.fireflies:
            self.state = GAME_OVER

    def draw(self, surface):
        surface.fill((14, 16, 30))
        if self.state == TITLE:
            self._text(surface, "Lantern & Fireflies", (WIDTH // 2, 140))
            self._text(surface, "Press SPACE or click to start", (WIDTH // 2, 200))
            return
        self.all_sprites.draw(surface)
        self._text(surface, f"Score: {self.score}", (70, 20))
        if self.state == GAME_OVER:
            self._text(surface, "All caught! Press SPACE to replay", (WIDTH // 2, HEIGHT // 2))

    def _text(self, surface, msg, center):
        label = self.font.render(msg, True, (240, 240, 255))
        surface.blit(label, label.get_rect(center=center))

    def run(self, max_frames=None):
        frames = 0
        while self.running:
            dt = min(self.clock.tick(FPS) / 1000, MAX_DT)
            for event in pygame.event.get():
                self.handle_event(event)
            keys = pygame.key.get_pressed()
            self.update(dt, keys)
            self.draw(self.screen)
            pygame.display.flip()
            frames += 1
            if max_frames is not None and frames >= max_frames:
                break
        pygame.quit()


if __name__ == "__main__":
    Game(seed=7).run()
