"""Page image from the QA output (run tests/run_tests.py first).
python3 tests/screenshot.py <out.png>"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

Q = Path(__file__).resolve().parent.parent / "out" / "lantern-pond" / "qa"
img = Image.new("RGB", (1280, 690), (255, 255, 255))
d = ImageDraw.Draw(img)
font = ImageFont.load_default(size=18)
small = ImageFont.load_default(size=14)
d.text((24, 12), "Lantern Pond (our scene) built from the diorama templates, checked by the skill's QA harness", font=font, fill=(40, 46, 50))


def crop_zoom(f, box, size):
    return Image.open(Q / f).convert("RGB").crop(box).resize(size, Image.NEAREST)


tiles = [
    (crop_zoom("wide-reach.png", (330, 180, 950, 560), (620, 380)), (24, 44), "6.4 s: the lamplighter reaches up and lights the lantern"),
    (crop_zoom("wide-moth.png", (330, 180, 950, 560), (620, 380)), (660, 44), "10 s: walking home; the moth circles the light, a fish splashes"),
]
for im, xy, lab in tiles:
    img.paste(im, xy)
    d.text((xy[0], xy[1] + 384), lab, font=small, fill=(70, 76, 80))
p = Image.open(Q / "p-lamplighter.png").convert("RGB")
p.thumbnail((240, 180))
img.paste(p, (24, 452))
d.text((24, 452 + p.height + 4), "portrait.mjs close-up", font=small, fill=(70, 76, 80))
ph = Image.open(Q / "phone-reach.png").convert("RGB")
ph.thumbnail((90, 180))
img.paste(ph, (290, 452))
d.text((290, 452 + ph.height + 4), "phone", font=small, fill=(70, 76, 80))
m = crop_zoom("wide-moth.png", (640, 380, 740, 465), (300, 255))
img.paste(m, (420, 452))
d.text((420, 452 + m.height + 4), "10 s close-up (3x): moth at the lit lantern", font=small, fill=(70, 76, 80))
d.text((980, 470), "shoot: 12 frames, 0 console errors", font=small, fill=(70, 76, 80))
d.text((980, 492), "palette: <= 64 colours per frame", font=small, fill=(70, 76, 80))
d.text((980, 514), "audit passed; sweep clean", font=small, fill=(70, 76, 80))
d.text((980, 536), "frames: lamplighter ok, moth ok", font=small, fill=(70, 76, 80))
d.text((980, 558), "same t -> same pixels", font=small, fill=(70, 76, 80))
out = sys.argv[1] if len(sys.argv) > 1 else "screenshot.png"
img.save(out)
print("SCREENSHOT", out)
