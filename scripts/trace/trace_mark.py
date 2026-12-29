#!/usr/bin/env python3
"""Trace the Catalyst Node from one panel of the brand board, or from all of them.

    python3 trace_mark.py <panel_id> [--preview]   one panel -> catalyst-node.<panel_id>.json
    python3 trace_mark.py --all [--preview]        every panel, then master, comparison, colors

Needs opencv-python, numpy and scipy, and source/WRLD_AI_Mockups.jpg (git-ignored).

Coordinates
    Board coordinates are continuous board pixels: pixel (i, j) covers [i, i+1] x [j, j+1].
    512-space puts the core centre at (256, 256) and scales the mark so the circle around
    it that touches the outer edge of the furthest node has radius 248 (MARGIN = 8 units).
    To go back:  board = boardOrigin + xy / boardScale   (boardScale = 512-units per board px).

Method
    Nodes are found on an 8x Lanczos upscale, but measured on the original pixels: a disc,
    antialiased and blurred like the board, is least-squares fitted to each one. Luma only,
    because the JPG stores chroma at half resolution. Nothing is symmetrized or rounded to
    a grid. Each node carries (x1, y1), where its spoke starts: board spokes do not all
    point exactly at the core centre.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import least_squares

ROOT = Path(__file__).resolve().parents[2]
BOARD = ROOT / 'source' / 'WRLD_AI_Mockups.jpg'
PANELS = Path(__file__).with_name('panels.json')
OUT = ROOT / 'source' / 'geometry'

VIEWBOX = 512
MARGIN = 8
UP = 8  # upscale for detection, masks and previews
SUB = 8  # subsamples per board pixel when rendering a model disc
LUMA = np.array([0.299, 0.587, 0.114])


# --- board access -----------------------------------------------------------

def load_panels():
    return json.loads(PANELS.read_text())


def load_board():
    bgr = cv2.imread(str(BOARD))
    if bgr is None:
        raise SystemExit(f'brand board not found: {BOARD}')
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB).astype(np.float64)


def usable_pixels(panel, wordmark=False):
    """Boolean mask over the crop: True where artwork may be measured."""
    x0, y0, x1, y1 = panel['crop']
    ok = np.ones((y1 - y0, x1 - x0), bool)
    hidden = panel['exclude'] + ([panel['wordmark']] if panel['wordmark'] and not wordmark else [])
    for a, b, c, d in hidden:
        ok[max(b - y0, 0):max(d - y0, 0), max(a - x0, 0):max(c - x0, 0)] = False
    return ok


def signal_of(rgb_crop, panel, ok):
    """Luma distance from the panel's ground, positive on artwork, zero where masked."""
    luma = rgb_crop @ LUMA
    signal = luma - np.median(luma[ok])
    if panel['ground'] == 'light':
        signal = -signal
    return np.where(ok, signal, 0)


def upscale(image):
    return cv2.resize(image, None, fx=UP, fy=UP, interpolation=cv2.INTER_LANCZOS4)


def artwork_level(signal):
    """Signal level that separates artwork from ground (Otsu on the 8x upscale)."""
    u8 = np.clip(upscale(signal), 0, 255).astype(np.uint8)
    return cv2.threshold(u8, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[0]


def coverage_mask(signal, level):
    """8x mask of the artwork, cut at half height between local paint and local ground.

    One global cut would fatten cyan (bright) against blue (dark). Where the neighbourhood
    holds no ground, or no artwork, there is no outline to find and the global level decides.
    """
    big = upscale(signal)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (4 * UP + 1, 4 * UP + 1))
    high, low = cv2.dilate(big, kernel), cv2.erode(big, kernel)
    has_outline = (low < level) & (high > level)
    mask = np.where(has_outline, big > (high + low) / 2, big > level)
    return cv2.medianBlur(mask.astype(np.uint8), 7).astype(bool)  # seams between the two rules


# --- detection --------------------------------------------------------------

def detect(signal, level):
    """Rough (x, y, r) of the core and of every satellite, in crop pixel-centre coordinates."""
    mask = coverage_mask(signal, level).astype(np.uint8)
    # Opening with a disc wider than any spoke leaves only the round parts. Sized from the
    # core, the thickest part: nodes are about 0.6 of its radius, half a spoke about 0.1.
    size = 2 * int(0.3 * cv2.distanceTransform(mask, cv2.DIST_L2, 5).max()) + 1
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))
    contours, _ = cv2.findContours(cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel),
                                   cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    blobs = []
    for contour in contours:
        area, perimeter = cv2.contourArea(contour), cv2.arcLength(contour, True)
        if perimeter and 4 * np.pi * area / perimeter ** 2 > 0.75:
            m = cv2.moments(contour)
            x, y = m['m10'] / m['m00'], m['m01'] / m['m00']
            blobs.append(((x + 0.5) / UP - 0.5, (y + 0.5) / UP - 0.5, np.sqrt(area / np.pi) / UP))
    middle = np.mean([b[:2] for b in blobs], axis=0)
    # The core is the largest blob; distance to the centroid breaks near-ties.
    core = max(blobs, key=lambda b: b[2] - 0.05 * np.hypot(b[0] - middle[0], b[1] - middle[1]))
    nodes = [b for b in blobs if b is not core]
    # Clockwise from twelve o'clock, so node i is the same node in every panel.
    nodes.sort(key=lambda b: np.arctan2(b[0] - core[0], core[1] - b[1]) % (2 * np.pi))
    return core, nodes


# --- sub-pixel fits, on original pixels -------------------------------------

def render_disc(xs, ys, x, y, r, blur):
    """Coverage of a blurred disc on the pixels xs x ys (consecutive integers)."""
    pad = 2
    fine = lambda v: v[0] - pad - 0.5 + (np.arange((len(v) + 2 * pad) * SUB) + 0.5) / SUB
    distance = np.hypot(fine(xs)[None] - x, fine(ys)[:, None] - y)
    disc = np.clip(0.5 + (r - distance) * SUB, 0, 1)
    if blur * SUB > 0.05:
        disc = cv2.GaussianBlur(disc, (0, 0), blur * SUB)
    disc = disc.reshape(len(ys) + 2 * pad, SUB, len(xs) + 2 * pad, SUB).mean((1, 3))
    return disc[pad:-pad, pad:-pad]


def fit_disc(signal, guess, use, blur=None):
    """Least-squares disc on the pixels where use(xx, yy) holds.

    Returns (x, y, r, blur, paint). Paint and ground levels are solved exactly at
    every step; blur is fitted too unless it is given.
    """
    half = int(np.ceil(guess[2] + 3))
    cx, cy = int(round(guess[0])), int(round(guess[1]))
    xs = np.arange(max(cx - half, 0), min(cx + half + 1, signal.shape[1]))
    ys = np.arange(max(cy - half, 0), min(cy + half + 1, signal.shape[0]))
    xx, yy = np.meshgrid(xs, ys)
    keep = use(xx, yy)
    pixels = signal[yy, xx][keep]

    def solve(p):
        disc = render_disc(xs, ys, *p[:3], p[3] if blur is None else blur)[keep]
        basis = np.stack([disc, np.ones_like(disc)], 1)
        level = np.linalg.lstsq(basis, pixels, rcond=None)[0]
        return basis @ level - pixels, level[0]

    start = [*guess[:3]] + ([0.2] if blur is None else [])
    lower = [guess[0] - 2, guess[1] - 2, guess[2] * 0.6, 0][:len(start)]
    upper = [guess[0] + 2, guess[1] + 2, guess[2] * 1.5, 1][:len(start)]
    contrast = np.ptp(pixels)
    fit = least_squares(lambda p: solve(p)[0] / contrast, start, bounds=(lower, upper),
                        loss='soft_l1', f_scale=0.05, diff_step=1e-4)
    return (*fit.x[:3], fit.x[3] if blur is None else blur, solve(fit.x)[1])


def fit_nodes(signal, core, rough):
    """Fit every satellite, leaving out the pixels its own spoke covers."""
    def away_from_spoke(node):
        ux, uy = np.subtract(core[:2], node[:2]) / np.hypot(*np.subtract(core[:2], node[:2]))

        def use(xx, yy):
            dx, dy = xx - node[0], yy - node[1]
            on_spoke = (dx * ux + dy * uy > 0) & (np.abs(dx * uy - dy * ux) < 2)
            return (np.hypot(dx, dy) < node[2] + 2.2) & ~on_spoke
        return use

    first = [fit_disc(signal, n, away_from_spoke(n)) for n in rough]
    blur = float(np.median([f[3] for f in first]))  # one board, one blur per panel
    return [fit_disc(signal, f, away_from_spoke(f), blur) for f in first], blur


def fit_core(signal, core, blur):
    """Fit the core from its outer edge only: its inside may be shaded or a ring."""
    for _ in range(3):
        x, y, r = core[:3]
        near_edge = lambda xx, yy: np.abs(np.hypot(xx - x, yy - y) - r - 0.15) < 1.45
        core = fit_disc(signal, core, near_edge, blur)
    return core


class Spoke:
    """Original pixels around one spoke, in (along, across) coordinates from the core."""

    def __init__(self, signal, ok, core, node):
        self.length = np.hypot(node[0] - core[0], node[1] - core[1])
        self.ux, self.uy = (node[0] - core[0]) / self.length, (node[1] - core[1]) / self.length
        self.paint = node[4]
        yy, xx = np.mgrid[0:signal.shape[0], 0:signal.shape[1]]
        dx, dy = xx - core[0], yy - core[1]
        along, across = dx * self.ux + dy * self.uy, dy * self.ux - dx * self.uy
        # Skip the crowded area at the core, where neighbouring spokes overlap.
        first = max(core[2] + 3, min(core[2] * 2.2, self.length / 2))
        keep = ok & (along > first) & (along < self.length - node[2] - 1.5) & (np.abs(across) < 2.8)
        self.along, self.across, self.pixels = along[keep], across[keep], signal[keep]

    def lean(self, start):
        """Weight of an offset at the spoke start, falling to zero at the node centre."""
        return (self.length - self.along) / (self.length - start)

    def profile(self, across, width, blur):
        """Line of the given width seen through a pixel and the board's blur."""
        step = 0.02
        grid = np.arange(-300, 301) * step
        line = np.clip(0.5 + (width / 2 - np.abs(grid)) / step, 0, 1)
        for side in (abs(self.ux), abs(self.uy)):  # pixel footprint across the line
            box = np.clip(0.5 + (side / 2 - np.abs(np.arange(-30, 31) * step)) / step, 0, 1)
            line = np.convolve(line, box / box.sum(), 'same')
        if blur > step:
            bell = np.exp(-0.5 * (np.arange(-60, 61) * step / blur) ** 2)
            line = np.convolve(line, bell / bell.sum(), 'same')
        return np.interp(across, grid, line)

    def residual(self, offset, width, blur, start):
        """Pixels minus a line painted like the node, over a fitted sloping ground."""
        line = self.paint * self.profile(self.across - offset * self.lean(start), width, blur)
        ground = np.stack([np.ones_like(self.along), self.along - self.length / 2], 1)
        rest = self.pixels - line
        return (rest - ground @ np.linalg.lstsq(ground, rest, rcond=None)[0]) / self.paint


def fit_spokes(spokes, blur, start):
    """One width for the panel, and each spoke's sideways offset where it starts.

    The width is the one that best reproduces the pixels when a spoke is painted in its
    node's own color, which is how the mark is drawn.
    """
    offsets, width = np.zeros(len(spokes)), 1.2
    for _ in range(3):
        offsets = np.array([least_squares(
            lambda q, s=s: s.residual(q[0], width, blur, start), [o], bounds=(-1, 1),
            loss='soft_l1', f_scale=0.1, diff_step=1e-3, x_scale=0.1).x[0]
            for s, o in zip(spokes, offsets)])
        width = least_squares(
            lambda w: np.concatenate([s.residual(o, w[0], blur, start) for s, o in zip(spokes, offsets)]),
            [width], bounds=(0.3, 4), loss='soft_l1', f_scale=0.1, diff_step=0.02).x[0]
    return float(width), offsets


def find_core_gap(signal, core, spokes):
    """Median radius at which the spokes rise to half height after the clear gap."""
    starts = []
    for s in spokes:
        radii = np.arange(core[2] + 0.4, core[2] + 8, 0.05)
        rows = []
        for across in (-0.4, 0, 0.4):
            mx = (core[0] + radii * s.ux - across * s.uy).astype(np.float32)[None]
            my = (core[1] + radii * s.uy + across * s.ux).astype(np.float32)[None]
            rows.append(cv2.remap(signal.astype(np.float32), mx, my, cv2.INTER_CUBIC)[0])
        ridge = np.mean(rows, 0)
        window = radii < core[2] + 4
        low = np.argmin(np.where(window, ridge, np.inf))
        full = np.median(ridge[(radii > radii[low] + 1.5) & (radii < radii[low] + 4)])
        above = np.nonzero(ridge[low:] > (ridge[low] + full) / 2)[0]
        if len(above):
            starts.append(radii[low + above[0]])
    if not starts:
        raise ValueError('no spoke rises out of the gap around the core')
    return float(np.median(starts))


# --- colors -----------------------------------------------------------------

def to_hex(rgb):
    return '#' + ''.join(f'{int(np.clip(round(v), 0, 255)):02X}' for v in rgb)


def hue_class(rgb):
    hue = cv2.cvtColor(np.float32([[rgb]]) / 255, cv2.COLOR_RGB2HSV)[0, 0, 0]
    return 'mark-blue' if hue > 200 else 'mark-cyan'  # blue sits near 212 deg, cyan near 189


def disc_interior(rgb, disc, fraction=0.6):
    yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
    return rgb[np.hypot(xx - disc[0], yy - disc[1]) <= disc[2] * fraction]


def sample_circle(rgb, centre, radius, angles):
    mx = (centre[0] + radius * np.cos(angles)).astype(np.float32)[None]
    my = (centre[1] + radius * np.sin(angles)).astype(np.float32)[None]
    # Cubic, because linear sampling dulls the rim, which is only about 2 px wide.
    return cv2.remap(rgb.astype(np.float32), mx, my, cv2.INTER_CUBIC)[0]


CIRCLE = np.arange(180) * 2 * np.pi / 180


def core_profile(rgb, core):
    """Median color on circles from the core centre out to just inside its edge."""
    return [(round(float(f), 2), np.median(sample_circle(rgb, core, f * core[2], CIRCLE), axis=0))
            for f in np.arange(0, 0.91, 0.1)]


def find_rim(rgb, core):
    """Width and color of the bright rim at the core's edge.

    Inside the rim the core shades from its centre color down to a luma minimum. The rim
    runs from that minimum to the fitted outer edge, and its color is its brightest point.
    """
    radii = np.arange(0.5 * core[2], 1.1 * core[2], 0.25)
    colors = np.array([np.median(sample_circle(rgb, core, r, CIRCLE), axis=0) for r in radii])
    luma = colors @ LUMA
    outer = radii > 0.75 * core[2]
    peak = np.argmax(np.where(outer, luma, -np.inf))
    inner = np.argmin(luma[:peak + 1])
    if not 0 < inner < peak:
        raise ValueError('the core has no rim')
    return core[2] - radii[inner], colors[peak]


def spoke_colors(rgb, core, nodes, names, starts, gap, width):
    """Full-strength spoke color per node class.

    A spoke is under two pixels wide and JPG chroma is half resolution, so no pixel shows
    its true color. Blur moves light but keeps the total: the color summed across the
    spoke, less the ground beside it, divided by the fitted width, is the paint.
    """
    reach, side = 4.0, 1.5  # px summed on each side of the spoke, then px of ground
    # Start where neighbouring spokes, 17 degrees apart at the least, are out of the way.
    first = (reach + 2) / np.sin(np.radians(17)) - gap
    yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
    found = {}
    for node, name, start in zip(nodes, names, starts):
        dx, dy = np.subtract(node[:2], start)
        length = np.hypot(dx, dy)
        along = ((xx - start[0]) * dx + (yy - start[1]) * dy) / length
        across = np.abs((yy - start[1]) * dx - (xx - start[0]) * dy) / length
        last = length - node[2] - 3
        if last - first < 8:
            continue
        beside = (along > first) & (along < last)
        ground = rgb[beside & (across > reach) & (across < reach + side)].mean(0)
        extra = (rgb[beside & (across < reach)].mean(0) - ground) * 2 * reach
        found.setdefault(name, []).append((ground + extra / width, last - first))
    return {name: np.average([c for c, _ in rows_], axis=0, weights=[w for _, w in rows_])
            for name, rows_ in found.items()}


def describe_glow(samples, ground, units):
    """Glow entry from (distance from the edge in px, color) samples, nearest first.

    color is the board as sampled closest to the edge. Every falloff stop is
    [distance in 512-units, opacity, paint]: paint at that opacity over ground gives the
    board's color back, so the stops can be drawn as a radial gradient. Hue drifts outwards.
    """
    stops = []
    for distance, color in samples:
        extra = np.maximum(color - ground, 0)
        opacity = float(np.max(extra / (255 - ground)))
        paint = to_hex(ground + extra / opacity) if opacity > 0.004 else stops[-1][2]
        stops.append([round(distance * units, 2), round(opacity, 3), paint])
    distances, opacities = [s[0] for s in stops], np.minimum.accumulate([s[1] for s in stops])
    half = np.interp(-opacities[0] / 2, -opacities, distances)
    return {'color': to_hex(samples[0][1]), 'paint': stops[0][2], 'opacity': stops[0][1],
            'halfRadius': round(float(half), 2), 'ground': to_hex(ground), 'falloff': stops}


def sample_glows(rgb, core, nodes, gap, units):
    """The glow around the core, the fainter one around the nodes, and the wide haze.

    Sampling starts where the shape's own blurred edge (core) or the dark fringe that
    sharpening left around it (nodes) has ended: 1 px and 2.5 px outside the edge.
    Between the spokes the board never gets back to its bare ground, so the core's glow is
    measured above the level it settles at there (its "ground"). The haze is what remains of
    that level once the other two glows are taken off.
    """
    yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
    reach = max(np.hypot(n[0] - core[0], n[1] - core[1]) + n[2] for n in nodes)
    ground = np.median(rgb[np.hypot(xx - core[0], yy - core[1]) > 1.25 * reach], axis=0)
    bearing = np.array([np.arctan2(n[1] - core[1], n[0] - core[0]) for n in nodes])
    turn = lambda a, b: np.abs((a - b + np.pi) % (2 * np.pi) - np.pi)

    around_core = []
    for d in (1, 1.5, 2, 2.5, 3, 4, 6, 8, 10, 12, 15, 20):
        r = core[2] + d
        clear = r * turn(CIRCLE[:, None], bearing[None]).min(1) > 3  # px from any spoke
        angles = CIRCLE if r < gap - 1.5 else CIRCLE[clear]
        around_core.append((d, np.median(sample_circle(rgb, core, r, angles), axis=0)))

    around_nodes = []
    for d in (2.5, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12):
        ring = [sample_circle(rgb, n, n[2] + d, CIRCLE[turn(CIRCLE, b) < 1.5])  # facing away
                for n, b in zip(nodes, bearing) if np.hypot(n[0] - core[0], n[1] - core[1]) > 0.8 * reach]
        around_nodes.append((d, np.mean(np.concatenate(ring), axis=0)))
    near = describe_glow(around_core, around_core[-1][1], units)
    of_nodes = describe_glow(around_nodes, ground, units)

    def light(glow, distance):
        """What a drawn glow adds over the ground, distance px outside its shape."""
        at = np.array([s[0] for s in glow['falloff']]) / units
        paint = np.array([[int(s[2][i:i + 2], 16) for i in (1, 3, 5)] for s in glow['falloff']])
        added = np.array([s[1] for s in glow['falloff']])[:, None] * (paint - ground)
        return np.stack([np.interp(distance, at, a, right=0) for a in added.T], -1)

    from_core = np.hypot(xx - core[0], yy - core[1])
    from_nodes = np.stack([np.hypot(xx - n[0], yy - n[1]) - n[2] for n in nodes])
    rays = np.arctan2(yy - core[1], xx - core[0])
    clear = (from_core * turn(rays[..., None], bearing).min(-1) > 2.6) & (from_nodes.min(0) > 3)
    left = rgb - light(near, from_core - core[2]) - sum(light(of_nodes, d) for d in from_nodes)
    haze = []
    for r in np.arange(16, 65, 4):
        ring = clear & (np.abs(from_core - r) < 2)
        haze.append((r - core[2], np.median(left[ring], axis=0)))
    return near, of_nodes, describe_glow(haze, ground, units)


# --- one panel --------------------------------------------------------------

def trace(rgb_board, panels, panel_id):
    """Measure one panel. Lengths in board px, positions in crop pixel-centre coordinates."""
    panel = panels[panel_id]
    x0, y0, x1, y1 = panel['crop']
    rgb = rgb_board[y0:y1, x0:x1]
    ok = usable_pixels(panel)
    signal = signal_of(rgb, panel, ok)
    rough_core, rough_nodes = detect(signal, artwork_level(signal))
    if len(rough_nodes) != panel['expectedNodes']:
        raise SystemExit(f'found {len(rough_nodes)} nodes, counted {panel["expectedNodes"]} by eye')
    nodes, blur = fit_nodes(signal, rough_core, rough_nodes)
    core = fit_core(signal, rough_core, blur)
    spokes = [Spoke(signal, ok, core, n) for n in nodes]
    gap = find_core_gap(signal, core, spokes)
    width, offsets = fit_spokes(spokes, blur, gap)

    in_color = panel['mode'] == 'color'
    node_rgb = [np.median(disc_interior(rgb, n), axis=0) for n in nodes]
    if 'nodeColorsFrom' in panel:
        # Nodes about 4 px wide cover two chroma samples of the JPG, so hue is not reliable.
        names = trace(rgb_board, panels, panel['nodeColorsFrom'])['names']
    else:
        names = [hue_class(c) if in_color else panel['mode'] for c in node_rgb]
    colors = {name: to_hex(np.median([c for c, n in zip(node_rgb, names) if n == name], axis=0))
              for name in panel['expectedColors']}
    starts = [(core[0] + gap * s.ux - o * s.uy, core[1] + gap * s.uy + o * s.ux)
              for s, o in zip(spokes, offsets)]
    profile = core_profile(rgb, core)
    ring = 0.0
    if 'mark-core-ring' in panel.get('coreColors', []):
        ring, ring_rgb = find_rim(rgb, core)
        colors['core'], colors['core-ring'] = to_hex(profile[0][1]), to_hex(ring_rgb)
    else:
        colors['core'] = to_hex(np.median(disc_interior(rgb, core, 0.7), axis=0))
    if in_color:
        colors['coreProfile'] = [[f, to_hex(c)] for f, c in profile]
    elif panel['wordmark']:
        colors['wordmark'] = wordmark_color(rgb, panel)
    colors['ground'] = to_hex(np.median(rgb[ok], axis=0))
    if 'spokeColors' in panel:
        found = spoke_colors(rgb, core, nodes, names, starts, gap, width)
        for node_name, spoke_name in zip(panel['expectedColors'], panel['spokeColors']):
            colors[spoke_name] = to_hex(found[node_name])
    if 'glow' in panel:
        units = normalize(np.array([n[:3] for n in nodes]), core[:2])
        colors.update(zip(panel['glow'], sample_glows(rgb, core, nodes, gap, units)))

    return {
        'core': core, 'nodes': nodes, 'names': names, 'gap': gap, 'width': width,
        'starts': starts, 'ring': ring, 'colors': colors,
    }


def wordmark_color(rgb, panel):
    """Median color deep inside the letters: the largest flat area of a one-color paint."""
    signal = signal_of(rgb, panel, usable_pixels(panel, wordmark=True))
    deep = cv2.erode(coverage_mask(signal, artwork_level(signal)).astype(np.uint8),
                     np.ones((2 * UP, 2 * UP), np.uint8))
    deep = deep[UP // 2::UP, UP // 2::UP].astype(bool) & ~usable_pixels(panel)
    return to_hex(np.median(rgb[deep], axis=0))


# --- geometry in 512-space --------------------------------------------------

def normalize(points, core_xy):
    """512-units per input unit, given node rows (x, y, r) and the core centre."""
    reach = np.hypot(points[:, 0] - core_xy[0], points[:, 1] - core_xy[1]) + points[:, 2]
    return (VIEWBOX / 2 - MARGIN) / reach.max()


def build_geometry(core, nodes, starts, names, gap, width, ring, core_color):
    """Geometry dict in 512-space from measurements in any one length unit."""
    nodes, starts = np.array([n[:3] for n in nodes]), np.array(starts)
    scale = normalize(nodes, core[:2])
    place = lambda xy: (np.asarray(xy) - core[:2]) * scale + VIEWBOX / 2
    n3 = lambda v: round(float(v), 3)
    return scale, {
        'viewBox': VIEWBOX,
        'center': {'x': VIEWBOX / 2, 'y': VIEWBOX / 2},
        'core': {'r': n3(core[2] * scale), 'ringWidth': n3(ring * scale), 'color': core_color},
        'coreGap': n3(gap * scale),
        'spokeWidth': n3(width * scale),
        'nodes': [{'x': n3(x), 'y': n3(y), 'r': n3(r * scale), 'color': name, 'x1': n3(a), 'y1': n3(b)}
                  for (x, y), r, name, (a, b) in zip(place(nodes[:, :2]), nodes[:, 2], names, place(starts))],
    }


def panel_geometry(panel_id, panel, t):
    core_color = panel['coreColors'][0] if panel['mode'] == 'color' else panel['mode']
    scale, g = build_geometry(t['core'], t['nodes'], t['starts'], t['names'], t['gap'],
                              t['width'], t['ring'], core_color)
    if t['ring']:
        g['core']['ringColor'] = panel['coreColors'][1]
    # Pixel-centre crop coordinates -> continuous board coordinates: + crop corner + 0.5.
    corner = [panel['crop'][i] + 0.5 + t['core'][i] - VIEWBOX / 2 / scale for i in (0, 1)]
    return {'panel': panel_id, **g, 'boardScale': round(scale, 6),
            'boardOrigin': {'x': round(corner[0], 4), 'y': round(corner[1], 4)}}


def rows(geometry, *keys):
    return np.array([[n[k] for k in keys] for n in geometry['nodes']])


def similarity(source, target):
    """Best scale and shift (no rotation) taking source points onto target points."""
    s, t = source - source.mean(0), target - target.mean(0)
    scale = (s * t).sum() / (s * s).sum()
    return scale, target.mean(0) - scale * source.mean(0)


def average_large(geometries, sources):
    """Mean of the large panels, each first scaled and shifted onto the first one."""
    anchor = lambda g: np.vstack([rows(g, 'x', 'y'), [[VIEWBOX / 2, VIEWBOX / 2]]])
    reference = geometries[sources[0]]
    aligned = []
    for panel_id in sources:
        g = geometries[panel_id]
        k, shift = similarity(anchor(g), anchor(reference))
        points = anchor(g) * k + shift
        aligned.append({
            'xy': points[:-1], 'core': [*points[-1], g['core']['r'] * k],
            'r': rows(g, 'r')[:, 0] * k, 'starts': rows(g, 'x1', 'y1') * k + shift,
            'gap': g['coreGap'] * k, 'width': g['spokeWidth'] * k,
        })
    mean = lambda key: np.mean([a[key] for a in aligned], axis=0)
    nodes = np.column_stack([mean('xy'), mean('r')])
    _, g = build_geometry(mean('core'), nodes, mean('starts'), [n['color'] for n in reference['nodes']],
                          mean('gap'), mean('width'), 0.0, 'mark-core-flat')
    return {'panel': 'master', 'sources': sources, **g}


def compare(master, g, assigned):
    """How far one panel sits from the master, in that panel's own board pixels."""
    to_board = lambda xy: np.array([g['boardOrigin']['x'], g['boardOrigin']['y']]) + xy / g['boardScale']
    with_core = lambda q: np.vstack([rows(q, 'x', 'y'), [[VIEWBOX / 2, VIEWBOX / 2]]])
    k, shift = similarity(with_core(master), to_board(with_core(g)))
    scale, origin = round(1 / k, 6), np.round(shift, 4)
    off = np.hypot(*(to_board(rows(g, 'x', 'y')) - origin - rows(master, 'x', 'y') / scale).T)
    return {
        'geometry': assigned,  # chosen in panels.json, not derived from the deviation
        'maxNodeDeviationPx': round(float(off.max()), 3),
        'rmsNodeDeviationPx': round(float(np.sqrt((off ** 2).mean())), 3),
        # Weights in master units. Line weight does not scale with the mark on the board.
        'spokeWidth': round(g['spokeWidth'] / g['boardScale'] * scale, 3),
        'coreRadius': round(g['core']['r'] / g['boardScale'] * scale, 3),
        'masterPlacement': {'boardOrigin': {'x': float(origin[0]), 'y': float(origin[1])},
                            'boardScale': scale},
    }


def summarize_colors(panel_colors):
    primary, flat = panel_colors['primary'], panel_colors['lockup-h-gradient']
    return {
        'note': 'Artwork colors sampled from the board (medians of interiors). Not UI palette colors.',
        'colors': {
            'mark-blue': primary['mark-blue'], 'mark-cyan': primary['mark-cyan'],
            'mark-core': primary['core'], 'mark-core-ring': primary['core-ring'],
            'mark-core-flat': flat['core'],
            'mark-spoke-blue': primary['mark-spoke-blue'], 'mark-spoke-cyan': primary['mark-spoke-cyan'],
            'white': panel_colors['onecolor-white-v']['wordmark'],
            'black': panel_colors['onecolor-black-h']['wordmark'],
            'darkgrey': panel_colors['mono-darkgrey']['wordmark'],
            'lightgrey': panel_colors['mono-lightgrey']['wordmark'],
        },
        'panels': panel_colors,
    }


# --- output -----------------------------------------------------------------

def dump(value, depth=0):
    """JSON with one node, or one flat object, per line."""
    pad = '  ' * (depth + 1)
    flat = json.dumps(value)
    if not isinstance(value, (dict, list)) or len(flat) <= 100:
        return flat
    if isinstance(value, dict):
        body = [f'{pad}{json.dumps(k)}: {dump(v, depth + 1)}' for k, v in value.items()]
        return '{\n' + ',\n'.join(body) + '\n' + '  ' * depth + '}'
    return '[\n' + ',\n'.join(pad + dump(v, depth + 1) for v in value) + '\n' + '  ' * depth + ']'


def write_json(name, value):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(dump(value) + '\n')


def draw_preview(rgb_board, panel, g):
    """Detected circles and spokes over the 8x crop."""
    x0, y0, x1, y1 = panel['crop']
    zoom = 2 * UP
    canvas = cv2.resize(rgb_board[y0:y1, x0:x1], None, fx=zoom, fy=zoom, interpolation=cv2.INTER_LANCZOS4)
    canvas = cv2.cvtColor(np.clip(canvas, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR)
    if panel['mode'] == 'darkgrey':
        canvas = cv2.convertScaleAbs(canvas, alpha=2.5)
    fixed = 16  # cv2 draws at 1/16 px with shift=4

    def at(x, y):
        bx = (g['boardOrigin']['x'] + x / g['boardScale'] - x0) * zoom - 0.5
        by = (g['boardOrigin']['y'] + y / g['boardScale'] - y0) * zoom - 0.5
        return int(round(bx * fixed)), int(round(by * fixed))

    def circle(x, y, r, color):
        cv2.circle(canvas, at(x, y), int(round(r / g['boardScale'] * zoom * fixed)), color, 1, cv2.LINE_AA, 4)

    circle(g['center']['x'], g['center']['y'], g['core']['r'], (0, 0, 255))
    circle(g['center']['x'], g['center']['y'], g['coreGap'], (0, 200, 255))
    for n in g['nodes']:
        cv2.line(canvas, at(n['x1'], n['y1']), at(n['x'], n['y']), (0, 0, 255), 1, cv2.LINE_AA, 4)
        circle(n['x'], n['y'], n['r'], (0, 0, 255) if n['color'] != 'mark-blue' else (0, 160, 255))
    return cv2.resize(canvas, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('panel', nargs='?')
    parser.add_argument('--all', action='store_true', help='every panel, plus master, comparison and colors')
    parser.add_argument('--preview', action='store_true', help='also write <panel>.preview.png (git-ignored)')
    args = parser.parse_args()
    panels = {k: p for k, p in load_panels().items() if p['mark'] == 'catalyst-node'}
    if args.all == bool(args.panel) or (args.panel and args.panel not in panels):
        parser.error(f'give --all or one panel of: {", ".join(panels)}')

    board = load_board()
    geometries, colors = {}, {}
    for panel_id in panels if args.all else [args.panel]:
        traced = trace(board, panels, panel_id)
        g = geometries[panel_id] = panel_geometry(panel_id, panels[panel_id], traced)
        colors[panel_id] = traced['colors']
        write_json(f'catalyst-node.{panel_id}.json', g)
        if args.preview:
            cv2.imwrite(str(OUT / f'{panel_id}.preview.png'), draw_preview(board, panels[panel_id], g))
        print(f'{panel_id}: {len(g["nodes"])} nodes, {g["boardScale"]:.3f} units/px')

    if args.all:
        master = average_large(geometries, [k for k, p in panels.items() if p['large']])
        write_json('catalyst-node.master.json', master)
        compared = {k: compare(master, g, panels[k]['geometry']) for k, g in geometries.items()}
        write_json('comparison.json', {'panels': compared})
        write_json('colors.json', summarize_colors(colors))
        for panel_id, c in compared.items():
            print(f'{panel_id}: max {c["maxNodeDeviationPx"]} px from master -> {c["geometry"]}')


if __name__ == '__main__':
    main()
