#!/usr/bin/env python3
"""Overlay a rendered SVG on its board panel and print how well the two shapes agree.

    python3 diff_overlay.py <panel_id> <svg> [--geometry master|own] [--rect X0,Y0,X1,Y1]
    python3 diff_overlay.py --all    every file in assets/logos/svg that has a panel

Prints IOU=<float> and writes source/geometry/<panel_id>.overlay.png (git-ignored), where
white is shared by both, red is only on the board and green is only in the SVG.
Needs opencv-python, numpy, scipy and resvg_py.

Placement: by default the SVG is a mark on the 512 viewBox. It is placed with the geometry
that comparison.json assigns to the panel; --geometry overrides that. For any other artwork
(lockup, app icon) pass --rect, the board rectangle its viewBox covers. The wordmark region
then counts too. --all takes the rectangles from placements.json, which render_marks.mjs
writes, looks only inside them, prints one line per region and writes no overlay.

Both sides go through the same steps. The SVG is rasterized at 8x over the panel's ground,
averaged down to board pixels as the board once was, enlarged 8x again and cut at half
height, exactly like the board crop. Without that step a spoke thinner than a pixel would
score as a mismatch because the board can only show it one pixel wide.
"""
import argparse
import json
import re
import sys
from pathlib import Path

import cv2
import numpy as np
import resvg_py

sys.path.insert(0, str(Path(__file__).resolve().parent))  # python -I leaves it out
from trace_mark import (LUMA, OUT, ROOT, UP, VIEWBOX, artwork_level, coverage_mask,  # noqa: E402
                        load_board, load_panels, usable_pixels)

SVG = ROOT / 'assets' / 'logos' / 'svg'


def mark_rect(panel_id, which):
    """Board rectangle covered by the 512 viewBox of this panel's mark."""
    entry = json.loads((OUT / 'comparison.json').read_text())['panels'][panel_id]
    if (which or entry['geometry']) == 'master':
        placement = entry['masterPlacement']
    else:
        placement = json.loads((OUT / f'catalyst-node.{panel_id}.json').read_text())
    x, y = placement['boardOrigin']['x'], placement['boardOrigin']['y']
    side = VIEWBOX / placement['boardScale']
    return x, y, x + side, y + side


def rasterize(svg, rect, crop, ground, zoom=UP):
    """The part of the SVG that falls on a board crop, zoom pixels per board pixel, as RGB."""
    x0, y0, x1, y1 = crop
    width, height = round((x1 - x0) * zoom), round((y1 - y0) * zoom)
    inner = re.sub(r'^\s*(<\?xml.*?\?>|<!--.*?-->|<!DOCTYPE.*?>|\s)*', '', svg, flags=re.S)
    tag = re.match(r'<svg\b[^>]*>', inner, re.S)
    if not tag or 'viewBox' not in tag[0]:
        raise SystemExit('the SVG needs a viewBox')
    # Nest it in a canvas the size of the crop, stretched over its board rectangle.
    placed = re.sub(r'\s(x|y|width|height|preserveAspectRatio)\s*=\s*("[^"]*"|\'[^\']*\')', '', tag[0])
    placed = placed.replace('<svg', f'<svg x="{rect[0] - x0}" y="{rect[1] - y0}" '
                            f'width="{rect[2] - rect[0]}" height="{rect[3] - rect[1]}" '
                            'preserveAspectRatio="none"', 1)
    canvas = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
              f'viewBox="0 0 {x1 - x0} {y1 - y0}">'
              f'<rect width="100%" height="100%" fill="rgb({",".join(str(int(v)) for v in ground)})"/>'
              f'{placed}{inner[tag.end():]}</svg>')
    png = np.frombuffer(bytes(resvg_py.svg_to_bytes(svg_string=canvas)), np.uint8)
    image = cv2.cvtColor(cv2.imdecode(png, cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)
    if image.shape[:2] != (height, width):
        raise SystemExit(f'rasterized to {image.shape[1]}x{image.shape[0]}, expected {width}x{height}')
    return image


def render_on_ground(svg, rect, crop, ground):
    """The SVG as the board would show it: RGB at board resolution, on the crop's pixels."""
    size = crop[2] - crop[0], crop[3] - crop[1]
    return cv2.resize(rasterize(svg, rect, crop, ground).astype(np.float64), size, interpolation=cv2.INTER_AREA)


def compare_shapes(board_rgb, svg_rgb, panel, ok, ground):
    """IoU of the two artwork masks inside the usable region, plus the masks."""
    sign = -1 if panel['ground'] == 'light' else 1
    signals = [np.where(ok, sign * ((rgb - ground) @ LUMA), 0) for rgb in (board_rgb, svg_rgb)]
    level = artwork_level(signals[0])  # one cut, taken from the board, for both sides
    region = np.kron(ok, np.ones((UP, UP), bool))
    board, drawn = (coverage_mask(s, level) & region for s in signals)
    return (board & drawn).sum() / max((board | drawn).sum(), 1), board, drawn


def compare_all(panels):
    """Every placed file against its panel; False if any is below its gate."""
    board, passed = load_board(), True
    comparison = json.loads((OUT / 'comparison.json').read_text())['panels']
    for name, place in json.loads((OUT / 'placements.json').read_text()).items():
        panel, rect = panels[place['panel']], place['rect']
        x0, y0, x1, y1 = panel['crop']
        crop = board[y0:y1, x0:x1]
        mark, everything = usable_pixels(panel), usable_pixels(panel, wordmark=True)
        ground = np.median(crop[everything], axis=0)
        drawn = render_on_ground((SVG / f'{name}.svg').read_text(), rect, panel['crop'], ground)
        yy, xx = np.mgrid[y0:y1, x0:x1] + 0.5
        inside = (xx > rect[0]) & (xx < rect[2]) & (yy > rect[1]) & (yy < rect[3])
        regions = {'mark': mark}
        if name.startswith('lockup'):
            regions |= {'wordmark': everything & ~mark, 'whole': everything}
        for region, ok in regions.items():
            iou = compare_shapes(crop, drawn, panel, ok & inside, ground)[0]
            assigned = comparison.get(place['panel'], {}).get('geometry', 'own')
            if region == 'whole' and assigned == 'master':
                gate = None  # its two regions are judged on their own
            else:
                # A 60 px mark drawn from the master cannot follow its JPG damage.
                gate = {'mark': 0.60 if assigned == 'master' else 0.85}.get(region, 0.80)
            passed &= gate is None or iou >= gate
            verdict = '' if gate is None else f'gate {gate:.2f} {"ok" if iou >= gate else "BELOW"}'
            print(f'{name:28s}{place["panel"]:19s}{region:10s}{iou:.4f}  {verdict}'.rstrip())
    return passed


def main():
    panels = load_panels()
    if sys.argv[1:] == ['--all']:
        sys.exit(not compare_all(panels))
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('panel', choices=panels)
    parser.add_argument('svg', type=Path)
    parser.add_argument('--geometry', choices=['master', 'own'])
    parser.add_argument('--rect', type=lambda v: tuple(float(n) for n in v.split(',')))
    args = parser.parse_args()

    panel = panels[args.panel]
    x0, y0, x1, y1 = panel['crop']
    board_rgb = load_board()[y0:y1, x0:x1]
    ok = usable_pixels(panel, wordmark=bool(args.rect))
    ground = np.median(board_rgb[ok], axis=0)
    svg_rgb = render_on_ground(args.svg.read_text(), args.rect or mark_rect(args.panel, args.geometry),
                               panel['crop'], ground)
    iou, board, drawn = compare_shapes(board_rgb, svg_rgb, panel, ok, ground)

    overlay = np.zeros((*board.shape, 3), np.uint8)  # BGR
    overlay[board & drawn] = (255, 255, 255)
    overlay[board & ~drawn] = (0, 0, 255)
    overlay[drawn & ~board] = (0, 200, 0)
    cv2.imwrite(str(OUT / f'{args.panel}.overlay.png'), overlay)
    print(f'IOU={iou:.4f}')


if __name__ == '__main__':
    main()
