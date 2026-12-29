#!/usr/bin/env python3
"""Trace the Radial Burst from the social avatar and the favicon on the brand board.

    python3 trace_burst.py

Writes source/geometry/radial-burst.avatar.json and radial-burst.favicon.json, in the same
512-space as the Catalyst Node (see trace_mark.py).

Method
    Each of the 16 terminals and 16 spokes is fitted on its own to the original pixels, and
    compared with the best regular 22.5-degree construction. If every point lies within
    REGULAR_PX of it, the construction is drawn; otherwise the measured positions are. On the
    board the burst is slightly irregular, and in the same places in both panels, so that is
    the drawing and not JPG noise; only leans below NOISE_PX are straightened. Sizes and line
    weights are means, and squares point along their nominal ray. The avatar's paints, and
    those of the disc behind it, are then solved together (shapes.unmix).
"""
import json

import cv2
import numpy as np

from shapes import box, cover, disc, fine_grid, fit_shape, ring, unmix
from trace_mark import (LUMA, MARGIN, VIEWBOX, load_board, load_panels, sample_circle,
                        to_hex, write_json)

COUNT = 16
ANGLES = np.radians(np.arange(COUNT) * 360 / COUNT - 90)  # clockwise from twelve o'clock
RAYS = np.stack([np.cos(ANGLES), np.sin(ANGLES)], 1)
SQUARES = np.arange(COUNT) % 2 == 0
REGULAR_PX = 0.5
NOISE_PX = 0.2  # the two panels disagree by this much about one end of a spoke
REACH = {'node': 1.4, 'spoke': 1.3, 'ring': 1.6}  # px around a shape before the next one


def rough_radii(signal):
    """First guess: centre from the crop, radii from the mean brightness along the rays."""
    centre = (np.array(signal.shape[::-1]) - 1) / 2
    for _ in range(3):  # the open ring is the only closed shape near the middle
        p, _paint = fit_shape(signal, lambda q: ring(*q[:4]), [*centre, 8, 2.5, 0.25],
                              [0.2, 0.2, 0.2, 0.2, 0.1], REACH['ring'])
        centre = p[:2]
    radii = np.arange(p[2] + 3, 45, 0.1)
    profile = np.array([sample_circle(signal, centre, r, ANGLES).mean() for r in radii])
    lit = profile > (profile.max() + np.median(np.sort(profile)[:30])) / 2
    edges = radii[1:][np.diff(lit.astype(int)) != 0]
    if len(edges) != 4:
        raise SystemExit(f'expected a spoke and a terminal along the rays, found edges at {edges}')
    return p, edges


def measure(signal):
    """Free fit of every shape, in crop pixels."""
    hub, (start, end, inner, outer) = rough_radii(signal)
    centre, middle, half = hub[:2], (inner + outer) / 2, (outer - inner) / 2
    nodes, spokes = [], []
    for k, (angle, ray) in enumerate(zip(ANGLES, RAYS)):
        at = centre + middle * ray
        if SQUARES[k]:
            shape = lambda q: box(q[0], q[1], q[2], q[3], q[3], abs(q[4]))
            p, paint = fit_shape(signal, shape, [*at, angle + 0.02, half, 0.8, 0.25],
                                 [0.2, 0.2, 0.1, 0.2, 0.2, 0.1], REACH['node'])
            nodes.append({'at': p[:2], 'turn': np.degrees(p[2] - angle), 'r': p[3], 'corner': abs(p[4]), 'paint': paint})
        else:
            p, paint = fit_shape(signal, lambda q: disc(*q[:3]), [*at, half, 0.25], [0.2, 0.2, 0.2, 0.1], REACH['node'])
            nodes.append({'at': p[:2], 'r': p[2], 'paint': paint})

        along = lambda xx, yy: ((xx - centre[0]) * ray[0] + (yy - centre[1]) * ray[1] - middle / 2) / 10
        p, paint = fit_shape(signal, lambda q: capsule(q[:2], q[2:4], q[4]),
                             [*(centre + (start + 1.3) * ray), *(centre + (end - 1.3) * ray), 2.6, 0.25],
                             [0.2] * 5 + [0.1], REACH['spoke'], along)
        spokes.append({'from': p[:2], 'to': p[2:4], 'width': p[4], 'paint': paint})
    weakest = min(s['paint'] for s in nodes + spokes)
    if weakest < 0.4 * np.median([s['paint'] for s in nodes + spokes]):
        raise SystemExit('a terminal or spoke is missing')
    return hub, nodes, spokes


def regularize(hub, nodes, spokes):
    """What to draw, in crop pixels, and how far the measured points lie from regular."""
    groups = [np.array([n['at'] for n in nodes]), np.array([s['from'] for s in spokes]), np.array([s['to'] for s in spokes])]
    # Every point is centre + radius * ray: linear in the centre and the three radii.
    rows, seen = [], []
    for g, points in enumerate(groups):
        for ray, point in zip(RAYS, points):
            for axis in (0, 1):
                row = np.zeros(5)
                row[axis], row[2 + g] = 1, ray[axis]
                rows.append(row)
                seen.append(point[axis])
    solution = np.linalg.lstsq(np.array(rows), np.array(seen), rcond=None)[0]
    regular = (np.array(rows) @ solution).reshape(3, COUNT, 2)
    off = np.hypot(*np.moveaxis(regular - groups, 2, 0))
    centre = solution[:2]
    ring_offset = float(np.hypot(*(hub[:2] - centre)))
    is_regular = max(off.max(), ring_offset) < REGULAR_PX
    at, start, end = regular if is_regular else groups
    # A lean smaller than the noise is no evidence of one: keep the spoke parallel to its ray.
    across = np.stack([-RAYS[:, 1], RAYS[:, 0]], 1)
    lean = ((end - start) * across).sum(1)
    lean = np.where(np.abs(lean) < NOISE_PX, lean, 0)[:, None]
    start, end = start + across * lean / 2, end - across * lean / 2
    mean = lambda items, key: float(np.mean([i[key] for i in items]))
    squares = [n for n, square in zip(nodes, SQUARES) if square]
    discs = [n for n, square in zip(nodes, SQUARES) if not square]
    return {
        'centre': centre if is_regular else hub[:2], 'at': at, 'from': start, 'to': end,
        'half': mean(squares, 'r'), 'corner': mean(squares, 'corner'), 'r': mean(discs, 'r'),
        'reach': solution[3:],  # mean radii of the spoke ends, where the spoke gradients stop
        'width': mean(spokes, 'width'), 'ring': float(hub[2]), 'ringWidth': float(hub[3]),
    }, {
        'construction': 'regular' if is_regular else 'measured',
        'maxNodeDeviationPx': round(float(off[0].max()), 3),
        'maxSpokeEndDeviationPx': round(float(off[1:].max()), 3),
        'rmsDeviationPx': round(float(np.sqrt((off ** 2).mean())), 3),
        'ringOffsetPx': round(ring_offset, 3),
        'maxSquareTurnDeg': round(float(max(abs(n['turn']) for n in squares)), 2),
    }


# --- color ------------------------------------------------------------------

def hue_name(rgb):
    """lime, violet, or cool for both blue and cyan, which are too close in hue to tell apart."""
    hue = cv2.cvtColor(np.float32([[rgb]]) / 255, cv2.COLOR_RGB2HSV)[0, 0, 0]
    if hue < 150:
        return 'lime'
    if hue > 220:
        return 'violet'
    return 'cool'


def color_names(rgb, b):
    """Color class of every terminal and spoke, from the pixels in its middle."""
    look = lambda xy: cv2.remap(rgb.astype(np.float32), *np.float32(xy).reshape(2, 1, 1), cv2.INTER_CUBIC)[0, 0]
    along = lambda k: [look(b['from'][k] + t * (b['to'][k] - b['from'][k])) for t in np.linspace(0.25, 0.75, 9)]
    nodes = [hue_name(look(xy)).replace('cool', 'cyan') for xy in b['at']]  # there are no blue terminals
    middle = [np.median(along(k), axis=0) for k in range(COUNT)]
    # Blue spokes sit near G 150, cyan ones near G 182.
    spokes = [hue_name(c).replace('cool', 'cyan' if c[1] > 168 else 'blue') for c in middle]
    return nodes, spokes


def capsule(a, b, width):
    """A spoke with round caps whose centres are a and b."""
    dx, dy = np.subtract(b, a)
    return box(*np.add(a, b) / 2, np.arctan2(dy, dx), np.hypot(dx, dy) / 2 + width / 2, width / 2, width / 2)


def solve_avatar_paint(rgb, b, node_names, spoke_names):
    """Paints of the burst and of its disc: colors by token name, and the gradients."""
    height, width = rgb.shape[:2]
    yy, xx = np.mgrid[0:height, 0:width]
    signal = rgb @ LUMA
    distance = np.hypot(xx - b['centre'][0], yy - b['centre'][1])
    # The disc is fitted from its edge alone.
    rim, _ = fit_shape(np.where(distance > 48, signal, np.median(signal[np.abs(distance - 50) < 2])),
                       lambda q: disc(*q[:3]), [*b['centre'], 55, 0.3], [0.2, 0.2, 0.2, 0.1], 4)
    grid = fine_grid(xx[0], yy[:, 0])
    dx, dy = grid[0] - b['centre'][0], grid[1] - b['centre'][1]
    radius = np.hypot(dx, dy)
    hats = lambda knots: [np.interp(radius, knots, row) for row in np.eye(len(knots))]

    def union(shapes):
        return np.max([cover(shape(*grid)) for shape in shapes], axis=0)

    names, layers, drawn = [], [], np.zeros_like(radius)
    for name in ('blue', 'cyan', 'violet'):
        ks = [k for k in range(COUNT) if spoke_names[k] == name]
        paint = union([capsule(b['from'][k], b['to'][k], b['width']) for k in ks])
        drawn = np.maximum(drawn, paint)
        for end, hat in zip(('inner', 'outer'), hats(b['reach'])):
            names.append(f'burst-spoke-{name}-{end}')
            layers.append(paint * hat)
    for name in ('lime', 'cyan', 'violet'):
        ks = [k for k in range(COUNT) if node_names[k] == name]
        paint = union([box(*b['at'][k], ANGLES[k], b['half'], b['half'], b['corner']) if SQUARES[k]
                       else disc(*b['at'][k], b['r']) for k in ks])
        drawn = np.maximum(drawn, paint)
        names.append(f'burst-{name}')
        layers.append(paint)
    outer = b['ring'] + b['ringWidth'] / 2
    paint = union([ring(*b['centre'], b['ring'], b['ringWidth'])])
    drawn = np.maximum(drawn, paint)
    names += ['ring', 'ring-x', 'ring-y']
    layers += [paint, paint * dx / outer, paint * dy / outer]
    plate = union([disc(*rim[:3])])
    haze_at = [4, 14]  # px; violet haze in the open ring, gone where the spokes start
    down = (grid[1] - rim[1]) / rim[2]
    names += ['disc', 'disc-y', 'haze', 'ground']
    layers += [plate * (1 - drawn) * f for f in (1, down, hats(haze_at)[0])] + [1 - np.maximum(plate, drawn)]
    paints, chroma_blur, error = unmix(rgb, layers, distance < rim[2] + 1.5, 0.25)
    found = dict(zip(names, paints))

    colors = {name: to_hex(found[name]) for name in names if name.startswith('burst-')}
    # The ring's paint changes along one direction: the main axis of its x and y slopes.
    slopes = np.stack([found['ring-x'], found['ring-y']])
    direction = np.linalg.svd(slopes)[0][:, 0]
    direction *= np.sign(direction.sum())
    change = direction @ slopes
    colors['burst-ring-start'] = to_hex(found['ring'] - change)
    colors['burst-ring-end'] = to_hex(found['ring'] + change)
    colors['mark-disc-start'] = to_hex(found['disc'] - found['disc-y'])
    colors['mark-disc-end'] = to_hex(found['disc'] + found['disc-y'])
    # Haze as a paint over the disc: extra = opacity * (paint - disc).
    extra = np.maximum(found['haze'], 0)
    opacity = float((extra / (255 - found['disc'])).max())
    colors['mark-disc-haze'] = to_hex(found['disc'] + extra / opacity)
    print(f'avatar paint: chroma blur {chroma_blur:.1f} px, rms error {error:.1f} levels, disc r {rim[2]:.2f} px')
    return colors, direction, rim, [[haze_at[0], opacity], [haze_at[1], 0]]


# --- output -----------------------------------------------------------------

def main():
    board = load_board()
    for panel_id, panel in load_panels().items():
        if panel['mark'] != 'radial-burst':
            continue
        x0, y0, x1, y1 = panel['crop']
        rgb = board[y0:y1, x0:x1]
        hub, nodes, spokes = measure(rgb @ LUMA)
        b, deviation = regularize(hub, nodes, spokes)
        print(f'{panel_id}: {json.dumps(deviation)}')
        size = np.where(SQUARES, b['half'], b['r'])
        scale = (VIEWBOX / 2 - MARGIN) / (np.hypot(*(b['at'] - b['centre']).T) + size).max()
        n3 = lambda v: round(float(v), 3)
        place = lambda xy: [n3(v) for v in (np.asarray(xy) - b['centre']) * scale + VIEWBOX / 2]
        if panel['mode'] == 'color':
            node_names, spoke_names = color_names(rgb, b)
            node_colors = [f'burst-{n}' for n in node_names]
            spoke_colors = [f'burst-spoke-{n}' for n in spoke_names]
            ring_color = 'burst-ring'
        else:
            node_colors = spoke_colors = [panel['mode']] * COUNT
            ring_color = panel['mode']
        g = {
            'panel': panel_id, **deviation, 'viewBox': VIEWBOX,
            'center': {'x': VIEWBOX / 2, 'y': VIEWBOX / 2},
            'ring': {'r': n3(b['ring'] * scale), 'width': n3(b['ringWidth'] * scale), 'color': ring_color},
            'spokeWidth': n3(b['width'] * scale), 'spokeCap': 'round',
            'nodes': [], 'spokes': [],
        }
        for k in range(COUNT):
            x, y = place(b['at'][k])
            square = {'shape': 'square', 'r': n3(b['half'] * scale), 'corner': n3(b['corner'] * scale), 'angle': k * 22.5}
            round_ = {'shape': 'circle', 'r': n3(b['r'] * scale)}
            g['nodes'].append({'x': x, 'y': y, **(square if SQUARES[k] else round_), 'color': node_colors[k]})
            (ax, ay), (bx, by) = place(b['from'][k]), place(b['to'][k])
            g['spokes'].append({'x1': ax, 'y1': ay, 'x2': bx, 'y2': by, 'color': spoke_colors[k]})
        if panel['mode'] == 'color':
            colors, direction, rim, haze = solve_avatar_paint(rgb, b, node_names, spoke_names)
            cx, cy = place(rim[:2])
            g['ring']['direction'] = [n3(v) for v in direction]  # unit vector, start to end color
            g['spokeReach'] = [n3(r * scale) for r in b['reach']]
            g['disc'] = {'x': cx, 'y': cy, 'r': n3(rim[2] * scale), 'haze': [[n3(r * scale), n3(a)] for r, a in haze]}
            g['colors'] = colors
        origin = np.array([x0, y0]) + 0.5 + b['centre'] - VIEWBOX / 2 / scale
        g['boardScale'] = round(float(scale), 6)
        g['boardOrigin'] = {'x': round(float(origin[0]), 4), 'y': round(float(origin[1]), 4)}
        write_json(f'radial-burst.{panel_id}.json', g)


if __name__ == '__main__':
    main()
