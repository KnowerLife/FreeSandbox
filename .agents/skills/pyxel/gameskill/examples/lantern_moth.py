"""Lantern Moth: fly the moth to each lantern to light it, dodge the bat.
Arrow keys move, R restarts after a win or a hit. GameSkill's own example."""
import pyxel

W, H = 128, 96
LANTERNS = [(20, 20), (100, 28), (64, 74)]


class App:
    def __init__(self):
        pyxel.init(W, H, title="Lantern Moth", fps=30)
        # moth sprite drawn in code into image bank 0 (8x8 at 0,0)
        art = ["..7..7..", "...77...", ".a7aa7a.", "aa7777aa", "aa7777aa", ".a.77.a.", "...77...", "........"]
        for y, row in enumerate(art):
            for x, c in enumerate(row):
                pyxel.images[0].pset(x, y, 0 if c == "." else int(c, 16))
        pyxel.sounds[0].set("c3e3g3c4", "p", "6", "f", 6)   # lantern lit
        pyxel.sounds[1].set("f2c2", "n", "7", "f", 10)      # hit by the bat
        pyxel.sounds[2].set("c3e3g3c4e4g4", "s", "5", "n", 8)  # win
        self.reset()
        pyxel.run(self.update, self.draw)

    def reset(self):
        self.x, self.y = 60.0, 44.0
        self.lit = [False] * len(LANTERNS)
        self.bat_x, self.bat_y = 0.0, float(pyxel.rndi(36, 60))
        self.bat_dir = 1
        self.state = "play"
        self.frames = 0

    @property
    def lit_count(self):
        return sum(self.lit)

    def update(self):
        if self.state != "play":
            if pyxel.btnp(pyxel.KEY_R):
                self.reset()
            return
        self.frames += 1
        dx = pyxel.btn(pyxel.KEY_RIGHT) - pyxel.btn(pyxel.KEY_LEFT)
        dy = pyxel.btn(pyxel.KEY_DOWN) - pyxel.btn(pyxel.KEY_UP)
        self.x = min(max(self.x + dx * 1.5, 0), W - 8)
        self.y = min(max(self.y + dy * 1.5, 8), H - 8)
        for i, (lx, ly) in enumerate(LANTERNS):
            if not self.lit[i] and abs(self.x + 4 - lx) < 6 and abs(self.y + 4 - ly) < 6:
                self.lit[i] = True
                pyxel.play(0, 0)
        self.bat_x += 1.2 * self.bat_dir
        if self.bat_x < 0 or self.bat_x > W - 8:
            self.bat_dir *= -1
            self.bat_y = float(pyxel.rndi(36, 60))
        if abs(self.x - self.bat_x) < 6 and abs(self.y - self.bat_y) < 5:
            self.state = "hit"
            pyxel.play(0, 1)
        elif all(self.lit):
            self.state = "won"
            pyxel.play(0, 2)

    def draw(self):
        pyxel.cls(1)
        for i, (lx, ly) in enumerate(LANTERNS):
            pyxel.line(lx, ly + 3, lx, H, 4)
            if self.lit[i]:
                pyxel.circ(lx, ly, 5, 9)
                pyxel.circ(lx, ly, 2, 10)
            else:
                pyxel.circb(lx, ly, 3, 13)
        pyxel.tri(self.bat_x, self.bat_y, self.bat_x + 8, self.bat_y, self.bat_x + 4, self.bat_y + 4, 0)
        pyxel.blt(self.x, self.y, 0, 0, 0, 8, 8, 0)
        pyxel.text(2, 1, f"LIT {self.lit_count}/{len(LANTERNS)}", 7)
        if self.state == "won":
            pyxel.text(34, 44, "ALL LANTERNS LIT", 10)
        elif self.state == "hit":
            pyxel.text(40, 44, "BAT! PRESS R", 8)


App()
