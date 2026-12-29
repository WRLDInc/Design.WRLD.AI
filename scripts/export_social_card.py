#!/usr/bin/env python3
"""Draws the card shown when https://design.wrld.ai is shared, from the logo PNGs and the fonts.

    python3 scripts/export_social_card.py

Needs Pillow. Run it after scripts/export_pngs.py; the output is committed.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PNG = ROOT / 'assets' / 'logos' / 'png'
OUT = ROOT / 'assets' / 'social' / 'og-card.png'
SIZE = (1200, 630)
MARGIN = 72
LINES = ('MANAGED INTELLIGENCE.', 'MEASURABLE EFFICIENCY.')
TITLE = 'WRLD.AI Design System'


def color(name):
    """A color token in the dark theme, aliases followed."""
    tokens = {t['name']: t['value'] for t in json.loads((ROOT / 'tokens' / 'tokens.json').read_text())['color']['tokens']}
    value = tokens[name]
    value = value['dark'] if isinstance(value, dict) else value
    return color(value.strip('{}')) if value.startswith('{') else value


def place(card, name, width, left, top):
    """Pastes a logo PNG, scaled down to `width`."""
    logo = Image.open(PNG / f'{name}-2048.png').convert('RGBA')
    logo = logo.resize((width, round(width * logo.height / logo.width)), Image.LANCZOS)
    card.alpha_composite(logo, (left, top))


def main():
    card = Image.new('RGBA', SIZE, color('surface-0'))
    place(card, 'catalyst-node-color', 480, SIZE[0] - 480 - 24, 81)
    place(card, 'lockup-horizontal-color', 240, MARGIN, MARGIN)

    draw = ImageDraw.Draw(card)
    display = ImageFont.truetype(ROOT / 'fonts' / 'BarlowSemiCondensed-Bold.ttf', 56)
    body = ImageFont.truetype(ROOT / 'fonts' / 'Barlow-Regular.ttf', 32)
    for i, line in enumerate(LINES):
        draw.text((MARGIN, 330 + 58 * i), line, font=display, fill=color('ink'), anchor='ls')
    draw.text((MARGIN, SIZE[1] - MARGIN), TITLE, font=body, fill=color('ink-muted'), anchor='ls')

    OUT.parent.mkdir(exist_ok=True)
    card.convert('RGB').save(OUT, 'PNG', optimize=True)
    print(f'{OUT.relative_to(ROOT)} {SIZE[0]}x{SIZE[1]}')


if __name__ == '__main__':
    main()
