# Glyph tables (GameSkill)

`cjk-12.json`, `cjk-16.json` and `cjk-title.json` cover exactly the characters the upstream examples
use. GameSkill baked them with the skill's own `scripts/bake-glyphs.py` from Noto Sans CJK SC
(`NotoSansCJK-Regular.ttc` and `NotoSansCJK-Bold.ttc`, face index 2), which is licensed under the
SIL Open Font License 1.1 (https://openfontlicense.org). They replace the author's tables, which were
rasterised from Hiragino Sans GB and are not covered by the MIT licence (see THIRD_PARTY.md).

Re-bake or extend them with the same command, for example:

    python3 scripts/bake-glyphs.py "灯笼" --size 16 --font /usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc --index 2 --out gameskill/glyphs/cjk-16.json
