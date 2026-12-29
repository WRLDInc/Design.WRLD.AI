#!/usr/bin/env python3
"""Side-by-side sheet for sign-off: every board panel next to its redrawn SVG.

    python3 comparison_sheet.py <output.png>

Both sides show the same board rectangle at the same scale on the same background. The sheet
contains board crops, so keep it out of this public repository. Needs Pillow besides the
needs of diff_overlay.py.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from diff_overlay import SVG, rasterize
from trace_mark import OUT, ROOT, load_board, load_panels

PAD, GAP, LABEL, HEADER = 56, 24, 76, 170
BARE_BOARD = np.s_[640:690, 1255:1300]  # beside the panels
PAGE, INK, QUIET = (240, 240, 242), (20, 20, 22), (92, 92, 98)
# Two columns, as (width, rows). Everything in a row shares one scale, chosen to fill the width.
# An item is (title, file, board rectangle shown, or None for the file's own box).
COLUMNS = [(2220, [
    [('Primary mark', 'catalyst-node-color', None)],
    [('Vertical lockup, color', 'lockup-vertical-color', None)],
    [('Vertical lockup, gradient', 'lockup-vertical-gradient', None)],
    [('Vertical lockup, white', 'lockup-vertical-white', None)],
]), (2480, [
    [('Horizontal lockup, color', 'lockup-horizontal-color', None)],
    [('Horizontal lockup, white', 'lockup-horizontal-white', None)],
    [('Horizontal lockup, black', 'lockup-horizontal-black', None)],
    [('Horizontal lockup, dark grey', 'lockup-horizontal-darkgrey', None)],
    [('Horizontal lockup, light grey', 'lockup-horizontal-lightgrey', None)],
    [('App icon', 'app-icon', (1090, 246, 1284, 419))],  # clear of the board's text and rules
    [('Social avatar', 'social-avatar', None), ('Favicon', 'favicon', None)],
])]


def shown_box(rect):
    return (*(int(np.floor(v)) - 3 for v in rect[:2]), *(int(np.ceil(v)) + 3 for v in rect[2:]))


def cells(board, name, box, rect, scale, light):
    """The board crop and the rendered file, both at this scale."""
    x0, y0, x1, y1 = box
    crop = board[y0:y1, x0:x1]
    # The panel's bare background, taken clear of the app icon's glow.
    ground = np.median(crop[:, :2] if light else board[BARE_BOARD], axis=(0, 1))
    drawn = rasterize((SVG / f'{name}.svg').read_text(), rect, (x0, y0, x1, y1), ground, scale)
    size = drawn.shape[1], drawn.shape[0]
    return Image.fromarray(np.clip(cv2.resize(crop, size, interpolation=cv2.INTER_LANCZOS4), 0, 255).astype(np.uint8)), \
        Image.fromarray(drawn)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('output', type=Path)
    output = parser.parse_args().output
    board = load_board()
    placements = json.loads((OUT / 'placements.json').read_text())
    panels = load_panels()
    font = lambda size: ImageFont.truetype(str(ROOT / 'fonts' / 'Barlow-Medium.ttf'), size)

    is_light = lambda name: panels[placements[name]['panel']]['ground'] == 'light'

    columns = []
    for width, rows in COLUMNS:
        drawn = []
        for items in rows:
            boxes = [box or shown_box(placements[name]['rect']) for _, name, box in items]
            room = width - GAP * (2 * len(items) - 1)
            scale = room / sum(2 * (box[2] - box[0]) for box in boxes)
            drawn.append([(title, *cells(board, name, box, placements[name]['rect'], scale, is_light(name)))
                          for (title, name, _), box in zip(items, boxes)])
        columns.append((width, drawn))
    height = max(sum(max(left.height for _, left, _ in row) + LABEL + GAP for row in rows) for _, rows in columns)
    sheet = Image.new('RGB', (sum(width for width, _ in columns) + 3 * PAD, height + HEADER + PAD - GAP), PAGE)
    draw = ImageDraw.Draw(sheet)
    draw.text((PAD, 44), 'WRLD.AI logos: brand board and redrawn files', INK, font(60))
    x = PAD
    for width, rows in columns:
        y = HEADER
        for row in rows:
            at = x
            for title, left, right in row:
                draw.text((at, y + 18), title, INK, font(42))
                for cell, caption in ((left, 'Brand board'), (right, 'Redrawn SVG')):
                    sheet.paste(cell, (at, y + LABEL))
                    draw.text((at + cell.width, y + 24), caption, QUIET, font(34), anchor='ra')
                    at += cell.width + GAP
            y += max(left.height for _, left, _ in row) + LABEL + GAP
        x += width + PAD
    sheet.save(output)
    print(f'{output}: {sheet.width} x {sheet.height}')


if __name__ == '__main__':
    main()
