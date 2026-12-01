#!/usr/bin/env python3
"""Style cards: list them, or print one as a block to paste into every asset request.
usage: python3 tools/card.py            # list
       python3 tools/card.py pixel-32   # the prompt block for one card
"""
import json, sys
from pathlib import Path
CARDS = Path(__file__).resolve().parent.parent / 'cards'


def load(card_id):
    p = Path(card_id)
    return json.loads((p if p.suffix == '.json' and p.exists() else CARDS / f'{card_id}.json').read_text())


def block(c):
    lim = c['limits']; lines = [f"STYLE CARD {c['id']}: {c['name']}", c['prompt'], 'Hard limits:']
    for k, v in lim.items():
        if k == 'palette': v = ' '.join(v)
        lines.append(f'  - {k}: {v}')
    lines.append('Avoid: ' + '; '.join(c['avoid']))
    return '\n'.join(lines)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        for p in sorted(CARDS.glob('*.json')):
            c = json.loads(p.read_text()); print(f"{c['id']:<18} {c['kind']:<6} {c['name']} - {c['use_for']}")
    else:
        print(block(load(sys.argv[1])))
