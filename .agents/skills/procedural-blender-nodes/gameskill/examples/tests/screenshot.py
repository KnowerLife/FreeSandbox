"""Page screenshot: the Lantern Path generator rendered from the saved file (Workbench).
  blender -b --factory-startup -P tests/screenshot.py -- out ../screenshot.png"""
import os
import sys

import bpy

src, png = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(os.path.join(src, "lantern_path.blend")))
sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y = 1280, 520
sc.display.shading.light = "STUDIO"
sc.display.shading.color_type = "MATERIAL"
sc.display.shading.show_shadows = True
sc.render.filepath = os.path.abspath(png)
bpy.ops.render.render(write_still=True)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _shrink import shrink  # noqa: E402

shrink(os.path.abspath(png))
print("SCREENSHOT", png)
