"""Lay the skill out the way `npx skills add` does: skills/scenario-godot-vfx next to skills/scenario-godot-expert."""
import shutil, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
ENTRY = HERE.parents[2]  # onsite/<slug>
OUT = HERE.parent / "out"
def layout() -> Path:
    skills = OUT / "skills"
    if skills.exists():
        shutil.rmtree(skills)
    shutil.copytree(ENTRY / "upstream", skills / "scenario-godot-vfx")
    shutil.copytree(ENTRY / "support" / "skills/game-engines/godot/scenario-godot-expert", skills / "scenario-godot-expert")
    for s in ("scenario-godot-vfx", "scenario-godot-expert"):
        sys.path.insert(0, str(skills / s / "scripts"))
    return skills
