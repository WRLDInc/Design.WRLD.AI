#!/usr/bin/env python3
"""Solve the paints of the small color marks: what must be drawn so the board shows what it shows.

    python3 solve_paints.py

Writes source/geometry/paints.json. Run render_marks.mjs first and again afterwards: the
solver reads the SVG files for their shapes and replaces their paints.

Method
    On the board these marks are about 60 to 105 px wide, and its JPG stores color at half
    resolution, so a plain sample is duller than the paint. Each file is drawn with trial
    paints, reduced to board pixels at its board position, saved as a JPG with the board's own
    tables and chroma sampling, and read exactly like the board. The trial paints are then
    moved by the difference, until both read the same.
    As a check on noise each panel is also solved from every other node: the two halves of a
    good solution agree. A panel whose halves do not agree takes its paints from FALLBACK.
"""
import io
import json
import re

import numpy as np
from PIL import Image

from diff_overlay import SVG, render_on_ground
from trace_mark import (BOARD, CIRCLE, OUT, VIEWBOX, load_board, sample_circle, to_hex, write_json)

PANELS = {  # panel: (file, name in tokens)
    'lockup-v': ('lockup-vertical-color', 'lockup-v'),
    'lockup-h-gradient': ('lockup-vertical-gradient', 'lockup-gradient'),
    'app-icon': ('app-icon', 'app-icon'),
    'lockup-h': ('lockup-horizontal-color', 'lockup-h'),
}
FALLBACK = {'lockup-h': 'lockup-v'}
CORE_AT = (0, 0.5, 0.8)  # shares of the core radius that get a gradient stop
NODE_SHARE = 0.35  # of a node's radius: the part the board's blur leaves alone
STEPS = 12
STABLE = 20  # levels the two half solutions of a paint may differ
SAME = 3  # levels: closer paints share one token
CLASSES = ('mark-blue', 'mark-cyan')
SPOKES = {c: c.replace('mark-', 'mark-spoke-') for c in CLASSES}


class Mark:
    """One panel's mark: where to read it on the board, and in its redrawn file."""

    def __init__(self, panel_id):
        self.source = (SVG / f'{PANELS[panel_id][0]}.svg').read_text()
        self.rect = json.loads((OUT / 'placements.json').read_text())[PANELS[panel_id][0]]['rect']
        own = json.loads((OUT / f'catalyst-node.{panel_id}.json').read_text())
        entry = json.loads((OUT / 'comparison.json').read_text())['panels'][panel_id]
        drawn = own
        if entry['geometry'] == 'master':
            master = json.loads((OUT / 'catalyst-node.master.json').read_text())
            drawn = {**master, **entry['masterPlacement'], 'core': {'r': entry['coreRadius']}}
        # Whole 16 px blocks, so the JPG's grid falls where it does on the board.
        low = [int(v // 16) * 16 for v in self.rect[:2]]
        high = [int(-(-v // 16)) * 16 for v in self.rect[2:]]
        self.crop = (*low, *high)
        self.on_board, self.in_file = self.places(own), self.places(drawn)
        self.names = [n['color'] for n in own['nodes']]

    def places(self, g):
        """Nodes (x, y, r), spoke starts and core in crop pixel-centre coordinates."""
        scale, origin = g['boardScale'], g['boardOrigin']
        put = lambda x, y: (origin['x'] + x / scale - self.crop[0] - 0.5, origin['y'] + y / scale - self.crop[1] - 0.5)
        return {'nodes': [(*put(n['x'], n['y']), n['r'] / scale) for n in g['nodes']],
                'starts': [put(n['x1'], n['y1']) for n in g['nodes']],
                'core': (*put(VIEWBOX / 2, VIEWBOX / 2), g['core']['r'] / scale)}

    def read(self, rgb, places, chosen):
        """Mean color of the chosen nodes and spokes per class, and the core's shading."""
        found = {}
        for name in CLASSES:
            ks = [k for k in chosen if self.names[k] == name]
            found[name] = np.mean([self.middle(rgb, places['nodes'][k], NODE_SHARE) for k in ks], axis=0)
            found[SPOKES[name]] = np.mean([self.along_spoke(rgb, places, k) for k in ks], axis=0)
        found[0] = self.middle(rgb, places['core'], CORE_AT[1] / 2)
        for share in CORE_AT[1:]:
            found[share] = sample_circle(rgb, places['core'], share * places['core'][2], CIRCLE).mean(0)
        return found

    @staticmethod
    def middle(rgb, disc, share):
        """Mean color of a disc's middle, up to this share of its radius."""
        return np.mean([sample_circle(rgb, disc, f * share * disc[2], CIRCLE).mean(0) for f in (0.2, 0.6, 1)], axis=0)

    @staticmethod
    def along_spoke(rgb, places, k):
        """Mean of the pixels within 1 px of a spoke, clear of the core's crowd and of the node."""
        a, node = np.array(places['starts'][k]), places['nodes'][k]
        length = np.hypot(*(np.array(node[:2]) - a))
        ux, uy = (np.array(node[:2]) - a) / length
        yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
        along = (xx - a[0]) * ux + (yy - a[1]) * uy
        across = np.abs((yy - a[1]) * ux - (xx - a[0]) * uy)
        last = length - node[2] - 1
        return rgb[(across < 1) & (along > min(3, last / 2)) & (along < last)].mean(0)

    def draw(self, paints):
        """The file in these paints, as the board would hold it."""
        color = lambda key: to_hex(np.clip(paints[key], 0, 255))
        source = self.source
        for role, key_of in (('node', lambda n: n), ('spoke', SPOKES.get)):
            names = iter(self.names)
            source = re.sub(rf'(data-role="{role}"[^>]*?fill=")[^"]+', lambda m: m[1] + color(key_of(next(names))), source)
        stops = ''.join(f'<stop offset="{share}" stop-color="{color(share)}"/>' for share in CORE_AT)
        source = re.sub(r'(<radialGradient id="[\w-]+--core"[^>]*>).*?(</radialGradient>)', rf'\g<1>{stops}\g<2>', source, flags=re.S)
        ground = np.array([17.0, 17, 17])  # bare board
        return as_board_jpg(render_on_ground(source, self.rect, self.crop, ground))

    def solve(self, board, chosen):
        x0, y0, x1, y1 = self.crop
        goal = self.read(board[y0:y1, x0:x1], self.on_board, chosen)
        paints = dict(goal)
        for step in range(STEPS):
            got = self.read(self.draw(paints), self.in_file, chosen)
            gain = 1 if step < STEPS // 2 else 0.5  # settle once close
            paints = {key: np.clip(paints[key] + gain * (goal[key] - got[key]), 0, 255) for key in goal}
        return paints, goal, self.read(self.draw(paints), self.in_file, chosen)


def as_board_jpg(rgb):
    with Image.open(BOARD) as board:
        tables = board.quantization
    file = io.BytesIO()
    Image.fromarray(np.clip(np.round(rgb), 0, 255).astype(np.uint8)).save(file, 'JPEG', qtables=tables, subsampling='4:2:0')
    return np.asarray(Image.open(file)).astype(np.float64)


def share_tokens(solved, taken):
    """Token names per panel and the color of each new token; near-identical colors share one."""
    panels, colors = {}, {}

    def token(name, rgb):
        kind = name.split('-')[1:3] if name.startswith('mark-spoke') else name.split('-')[1:2]
        rgb = np.round(np.clip(rgb, 0, 255))
        for other, color in {**taken, **colors}.items():
            alike = other.split('-')[1:1 + len(kind)] == kind
            if alike and np.abs(rgb - [int(color[i:i + 2], 16) for i in (1, 3, 5)]).max() <= SAME:
                return other
        colors[name] = to_hex(rgb)
        return name

    for panel_id, paints in solved.items():
        label = PANELS[panel_id][1]
        panels[panel_id] = {
            **{key: token(f'{key}-{label}', paints[key]) for key in (*CLASSES, *SPOKES.values())},
            'core': [[share, token(f'mark-core-{label}-{round(share * 100)}', paints[share])] for share in CORE_AT],
        }
    return panels, colors


def main():
    board = load_board()
    solved, readings = {}, {}
    for panel_id in PANELS:
        mark = Mark(panel_id)
        paints, goal, got = mark.solve(board, range(16))
        halves = [mark.solve(board, [k for k in range(16) if k // 2 % 2 == half])[0] for half in (0, 1)]
        apart = max(float(np.abs(halves[0][key] - halves[1][key]).max()) for key in (*CLASSES, *SPOKES.values()))
        stable = apart <= STABLE
        if stable:
            solved[panel_id] = paints
        print(f'{panel_id}: halves up to {apart:.0f} levels apart' + ('' if stable else f', uses {FALLBACK[panel_id]}'))
        readings[panel_id] = {'halvesApart': round(apart), 'stable': stable, 'values': {
            f'core-{round(key * 100)}' if key in CORE_AT else key:
            {'board': to_hex(goal[key]), 'simulated': to_hex(got[key]), 'paint': to_hex(paints[key])} for key in goal}}
    primary = json.loads((OUT / 'colors.json').read_text())['colors']
    panels, colors = share_tokens(solved, {k: v for k, v in primary.items() if k.startswith('mark-') and k != 'mark-core-flat'})
    for panel_id, stand_in in FALLBACK.items():
        if panel_id not in panels:
            panels[panel_id] = panels[stand_in]
    write_json('paints.json', {
        'note': 'Token names each panel is painted with. readings: the board, the redrawn file as a JPG of the '
                'same kind, and the paint that made them agree.',
        'panels': panels, 'colors': colors, 'readings': readings,
    })


if __name__ == '__main__':
    main()
