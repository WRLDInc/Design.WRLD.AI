#!/usr/bin/env python3
"""Find the face of the board's "WRLD AI", fit it to every lockup and write its outlines.

    python3 outline_wordmark.py <font folder>

Writes source/geometry/wordmark-candidates.json (scores) and source/geometry/wordmark.json
(outlines, position on every panel, sampled paint). Needs fonttools and skia-pathops besides the needs
of trace_mark.py. The font folder holds the CANDIDATES files, downloaded from
github.com/google/fonts; they are not part of this repository.

Method
    A candidate is rasterized with its own horizontal and vertical scale, baseline, blur and
    six letter positions, and all of them are least-squares fitted to the board's pixels.
    Scores come from the two largest lockups. The winner is then refined: its weight axis,
    and one width factor per letter, because the board's letters are not all as wide as the
    font's. Letter widths and positions agree between panels to about 0.5 px, so one
    outline is shared and every panel only places and stretches it.

Units
    The outline is in font units, y down, with (0, 0) at the left end of W on the cap line.
    A panel's rect is where the outline's box sits on the board, in board pixels.
"""
import argparse
import json
from multiprocessing import Pool
from pathlib import Path

import cv2
import numpy as np
import pathops
import resvg_py
from fontTools.pens.basePen import decomposeQuadraticSegment
from fontTools.pens.recordingPen import RecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from scipy.optimize import least_squares

from diff_overlay import compare_shapes, render_on_ground
from trace_mark import LUMA, OUT, UP, load_board, load_panels, to_hex, usable_pixels

LETTERS = 'WRLDAI'  # the space only shows as a gap
LARGE = ('onecolor-white-v', 'lockup-h-gradient')
CANDIDATES = {  # name: (path in google/fonts, axis values)
    'Roboto Bold': ('ofl/roboto/Roboto[wdth,wght].ttf', {'wght': 700}),
    'Roboto Medium': ('ofl/roboto/Roboto[wdth,wght].ttf', {'wght': 500}),
    'Heebo Bold': ('ofl/heebo/Heebo[wght].ttf', {'wght': 700}),
    'Inter Bold': ('ofl/inter/Inter[opsz,wght].ttf', {'wght': 700, 'opsz': 32}),
    'Barlow Bold': ('ofl/barlow/Barlow-Bold.ttf', {}),
    'Barlow Semi Condensed Bold': ('ofl/barlowsemicondensed/BarlowSemiCondensed-Bold.ttf', {}),
}
WEIGHTS = range(620, 741, 20)
PAINT_GROUPS = {'color': ('WRLD', 'A', 'I')}  # letters that share one flat paint; default: all
# Where a gradient may bend, as (letter, side).
BENDS = [('W', 0), ('R', 0), ('D', 0), ('D', 1), ('A', 0), ('I', 1)]
GRADIENTS = ('lockup-v', 'lockup-h-gradient')  # the other lockups are flat


# --- font outlines ----------------------------------------------------------

class Face:
    """The six letters of one font instance, as absolute M/L/Q/Z segments in font units."""

    def __init__(self, folder, name, **axes):
        path, wanted = CANDIDATES[name]
        font = TTFont(folder / Path(path).name)
        if 'fvar' in font:
            limits = {a.axisTag: {**wanted, **axes}.get(a.axisTag, a.defaultValue) for a in font['fvar'].axes}
            font = instancer.instantiateVariableFont(font, limits)
        glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
        self.segments, self.left, self.right = [], [], []
        for letter in LETTERS:
            # Variable fonts build letters from overlapping strokes; merge them into one outline.
            outline, pen = pathops.Path(), RecordingPen()
            glyphs[cmap[ord(letter)]].draw(outline.getPen(glyphSet=glyphs))
            outline.simplify(fix_winding=True)
            outline.draw(pen)
            self.segments.append(list(self.simplify(pen.value)))
            self.left.append(outline.bounds[0])
            self.right.append(outline.bounds[2])
            self.cap = outline.bounds[3]
        self.widths = np.subtract(self.right, self.left)
        self.version = font['name'].getDebugName(5)

    @staticmethod
    def simplify(recording):
        for command, points in recording:
            if command == 'moveTo':
                yield 'M', points
            elif command == 'lineTo':
                yield 'L', points
            elif command == 'qCurveTo':
                for control, end in decomposeQuadraticSegment(points):
                    yield 'Q', (control, end)
            elif command in ('closePath', 'endPath'):
                yield 'Z', ()
            else:
                raise ValueError(f'unexpected {command} in the outline')

    def path(self, i, x, scale_x, cap_y, scale_y):
        """Letter i as path data: its left end at x, its cap line at cap_y, y down."""
        at = lambda p: f'{x + (p[0] - self.left[i]) * scale_x:.4f},{cap_y + (self.cap - p[1]) * scale_y:.4f}'
        return ' '.join(' '.join([command + at(points[0]), *map(at, points[1:])]) if points else command
                        for command, points in self.segments[i])


# --- fitting on original pixels ---------------------------------------------

class Lettering:
    """The wordmark pixels of one panel: luma distance from the ground, positive on artwork."""

    def __init__(self, board, panels, panel_id):
        self.x0, self.y0, x1, y1 = panels[panel_id]['wordmark']
        luma = board[self.y0:y1, self.x0:x1] @ LUMA
        edge = np.median(np.concatenate([luma[:2].ravel(), luma[-2:].ravel()]))
        self.signal = edge - luma if panels[panel_id]['ground'] == 'light' else luma - edge
        self.contrast = np.percentile(self.signal, 98)
        inked = self.signal > 0.35 * np.median(self.signal[self.signal > self.contrast / 3])
        bounds = np.flatnonzero(np.diff(np.pad(inked.any(0), 1).astype(int))).reshape(-1, 2)
        self.runs = [(a, b) for a, b in bounds if b - a > 3]
        if len(self.runs) != len(LETTERS):
            raise SystemExit(f'{panel_id}: found {len(self.runs)} letters')
        rows_ = np.flatnonzero((self.signal > self.contrast / 2).any(1))
        self.top, self.bottom = rows_[0], rows_[-1] + 1
        # Gaps between letters are over 2 px, so every pixel column belongs to one letter.
        gaps = [(a[1] + b[0]) / 2 for a, b in zip(self.runs, self.runs[1:])]
        self.owner = np.digitize(np.arange(self.signal.shape[1]) + 0.5, gaps)

    def coverage(self, face, lefts, scales, cap_y, scale_y, blur):
        height, width = self.signal.shape
        paths = ''.join(f'<path d="{face.path(i, x, s, cap_y, scale_y)}"/>'
                        for i, (x, s) in enumerate(zip(lefts, scales)))
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width * UP}" '
               f'height="{height * UP}"><rect width="100%" height="100%"/><g fill="#fff">{paths}</g></svg>')
        png = np.frombuffer(bytes(resvg_py.svg_to_bytes(svg_string=svg)), np.uint8)
        image = cv2.imdecode(png, cv2.IMREAD_GRAYSCALE) / 255
        if blur > 0.02:
            image = cv2.GaussianBlur(image, (0, 0), blur * UP)
        return cv2.resize(image, (width, height), interpolation=cv2.INTER_AREA)

    def misfit(self, coverage):
        """Pixels minus the letters, each painted in its own best level with a slope along x."""
        rest = np.empty_like(self.signal)
        for i in range(len(LETTERS)):
            mine = self.owner == i
            cover, seen = coverage[:, mine], self.signal[:, mine]
            slope = cover * np.linspace(-1, 1, mine.sum())
            basis = np.stack([cover.ravel(), slope.ravel(), np.ones(cover.size)], 1)
            rest[:, mine] = seen - (basis @ np.linalg.lstsq(basis, seen.ravel(), rcond=None)[0]).reshape(cover.shape)
        return (rest / self.contrast).ravel()

    def solve(self, unpack, start, steps):
        run = least_squares(lambda p: self.misfit(self.coverage(*unpack(p))), start, x_scale=steps,
                            diff_step=2e-3, loss='soft_l1', f_scale=0.1, max_nfev=25)
        rest = self.misfit(self.coverage(*unpack(run.x)))
        return run.x, float(np.sqrt(np.mean(rest ** 2)))

    def fit_letters(self, face, free_widths):
        """Fit the letters one by one, with a common width factor or one factor each."""
        wide = np.array([b - a for a, b in self.runs]) / face.widths
        middle = np.array([(a + b) / 2 for a, b in self.runs])
        k = 1000  # keeps all parameters near the same size
        count = len(LETTERS) if free_widths else 1
        scale = np.full(count, np.median(wide[:4])) * k
        scale_y = (self.bottom - self.top) / face.cap * k
        # Letters are placed by their middles, which hardly depend on their widths.
        unpack = lambda p: (face, p[3:9] - face.widths * p[9:] / k / 2, np.broadcast_to(p[9:] / k, 6),
                            p[0], p[1] / k, abs(p[2]))
        p, rms = self.solve(unpack, [self.top, scale_y, 0.25, *middle, *scale],
                            [0.3, 1, 0.1, *[0.3] * 6, *[1] * count])
        _, lefts, scales, cap_y, scale_y, blur = unpack(p)
        return {'lefts': lefts, 'scales': scales, 'cap_y': cap_y, 'scale_y': scale_y, 'blur': blur, 'rms': rms}

    def fit_shared(self, face, lefts, scales):
        """Fit only the position and size of a wordmark whose letters are already set out."""
        end = lefts[-1] + face.widths[-1] * scales[-1]
        k = 1000
        unpack = lambda p: (face, p[0] + lefts * p[1] / k, scales * p[1] / k, p[2], p[3] / k, abs(p[4]))
        start = [self.runs[0][0], (self.runs[-1][1] - self.runs[0][0]) / end * k,
                 self.top, (self.bottom - self.top) / face.cap * k, 0.25]
        p, rms = self.solve(unpack, start, [0.3, 1, 0.3, 1, 0.1])
        rect = {'x': self.x0 + p[0], 'y': self.y0 + p[2], 'width': end * p[1] / k, 'height': face.cap * p[3] / k}
        return {key: round(float(v), 3) for key, v in rect.items()}, rms


# --- paint ------------------------------------------------------------------

def sample_paint(board, panels, panel_id, rect, lefts, rights):
    """Flat colors (with each letter's own as evidence), or gradient stops [offset, color].

    Only pixels at least 2 px inside a letter count, clear of blurred edges and JPG chroma.
    """
    x0, y0, x1, y1 = panels[panel_id]['wordmark']
    rgb = board[y0:y1, x0:x1]
    distance = np.abs(rgb - np.median(rgb[:2], axis=(0, 1))).max(2)
    inside = cv2.erode((distance > distance.max() * 0.45).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    offset = (np.arange(x0, x1) + 0.5 - rect['x']) / rect['width']
    letter = [(offset > a - 0.005) & (offset < b + 0.005) for a, b in zip(lefts, rights)]
    if panel_id not in GRADIENTS:
        groups = PAINT_GROUPS.get(panels[panel_id]['mode'], (LETTERS,))
        paint = lambda name: to_hex(np.median(rgb[inside & np.any([letter[LETTERS.index(c)] for c in name], 0)], axis=0))
        return {'flat': {name: paint(name) for name in groups}, 'letters': {c: paint(c) for c in LETTERS}}
    knots = np.array([(lefts, rights)[side][LETTERS.index(name)] for name, side in BENDS])
    ys, xs = np.nonzero(inside)
    hats = np.stack([np.interp(offset[xs], knots, row) for row in np.eye(len(knots))], 1)
    colors = np.stack([least_squares(lambda c, v=rgb[ys, xs, channel]: hats @ c - v, np.full(len(knots), 128.0),
                                     loss='soft_l1', f_scale=4).x for channel in range(3)], 1)
    return {'stops': [[round(float(k), 3), to_hex(c)] for k, c in zip(knots, colors)]}


def painted_svg(paths, box, paint):
    """The wordmark in its sampled paint, for the overlap score."""
    if 'stops' in paint:
        stops = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in paint['stops'])
        defs = f'<linearGradient id="g" gradientUnits="userSpaceOnUse" x2="{box[0]}">{stops}</linearGradient>'
        fills = ['url(#g)'] * len(paths)
    else:
        defs, fills = '', [color for name, color in paint['flat'].items() for _ in name]
    body = ''.join(f'<path fill="{f}" d="{d}"/>' for f, d in zip(fills, paths))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {box[0]} {box[1]}">{defs}{body}</svg>'


def overlap(board, panels, panel_id, svg, rect):
    """IoU on the wordmark region, measured as diff_overlay.py does."""
    panel = panels[panel_id]
    x0, y0, x1, y1 = panel['crop']
    crop = board[y0:y1, x0:x1]
    everything = usable_pixels(panel, wordmark=True)
    region = everything & ~usable_pixels(panel)
    ground = np.median(crop[everything], axis=0)
    corners = (rect['x'], rect['y'], rect['x'] + rect['width'], rect['y'] + rect['height'])
    drawn = render_on_ground(svg, corners, panel['crop'], ground)
    return round(float(compare_shapes(crop, drawn, panel, region, ground)[0]), 4)


# --- the two steps ----------------------------------------------------------

def score(job):
    folder, name, panel_id, axes, free_widths = job
    board, panels = load_board(), load_panels()
    face = Face(folder, name, **axes)
    fit = Lettering(board, panels, panel_id).fit_letters(face, free_widths)
    x = fit['lefts'][0]
    width = fit['lefts'][-1] + face.widths[-1] * fit['scales'][-1] - x
    height = face.cap * fit['scale_y']
    x0, y0 = panels[panel_id]['wordmark'][:2]
    rect = {'x': x0 + x, 'y': y0 + fit['cap_y'], 'width': width, 'height': height}
    lefts = (fit['lefts'] - x) / width
    rights = lefts + face.widths * fit['scales'] / width
    paths = [face.path(i, l * width, s, 0, fit['scale_y']) for i, (l, s) in enumerate(zip(lefts, fit['scales']))]
    paint = sample_paint(board, panels, panel_id, rect, lefts, rights)
    return {'iou': overlap(board, panels, panel_id, painted_svg(paths, (width, height), paint), rect),
            'rms': round(fit['rms'], 4), 'stretch': round(float(np.median(fit['scales']) / fit['scale_y']), 4),
            'lefts': lefts, 'rights': rights}


def place(job):
    folder, name, axes, panel_id, lefts, scales = job
    return Lettering(load_board(), load_panels(), panel_id).fit_shared(Face(folder, name, **axes), lefts, scales)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('fonts', type=Path)
    folder = parser.parse_args().fonts
    board, panels = load_board(), load_panels()
    lockups = [i for i, p in panels.items() if p['wordmark']]
    public = lambda r: {key: r[key] for key in ('iou', 'rms', 'stretch')}

    with Pool() as pool:
        jobs = [(folder, name, p, {}, False) for name in CANDIDATES for p in LARGE]
        results = iter(pool.map(score, jobs, chunksize=1))
        table = {name: {p: public(next(results)) for p in LARGE} for name in CANDIDATES}
        mean = lambda name: np.mean([table[name][p]['iou'] for p in LARGE])
        winner = max(table, key=mean)

        jobs = [(folder, winner, p, {'wght': w}, True) for w in WEIGHTS for p in LARGE]
        results = iter(pool.map(score, jobs, chunksize=1))
        weights = {w: {p: public(next(results)) for p in LARGE} for w in WEIGHTS}
        weight = min(weights, key=lambda w: np.mean([weights[w][p]['rms'] for p in LARGE]))

        # Letter positions and widths: the mean of all panels, each as a share of its width.
        axes = {'wght': weight}
        fits = pool.map(score, [(folder, winner, p, axes, True) for p in lockups], chunksize=1)
        lefts = np.mean([f['lefts'] for f in fits], axis=0)
        rights = np.mean([f['rights'] for f in fits], axis=0)
        spread = max(np.abs(np.array([f[k] for f in fits]) - m).max() for k, m in (('lefts', lefts), ('rights', rights)))
        face = Face(folder, winner, **axes)
        # Box width in font units: the letters keep the font's width on average.
        width = face.widths.sum() / (rights - lefts).sum()
        scales = (rights - lefts) * width / face.widths
        placed = pool.map(place, [(folder, winner, axes, p, lefts * width, scales) for p in lockups], chunksize=1)

    n2 = lambda v: round(float(v), 2)
    glyphs = [{'char': c, 'x': [n2(lefts[i] * width), n2(rights[i] * width)], 'widthFactor': round(float(scales[i]), 4),
               'd': face.path(i, lefts[i] * width, scales[i], 0, 1)} for i, c in enumerate(LETTERS)]
    placements = {}
    for panel_id, (rect, rms) in zip(lockups, placed):
        paint = sample_paint(board, panels, panel_id, rect, lefts, rights)
        svg = painted_svg([g['d'] for g in glyphs], (width, face.cap), paint)
        placements[panel_id] = {'rect': rect, 'iou': overlap(board, panels, panel_id, svg, rect),
                                'rms': round(rms, 4), **paint}

    path = CANDIDATES[winner][0]
    write('wordmark-candidates.json', {
        'note': 'iou: overlap with the board; rms: pixel error as a share of the letter contrast; '
                'stretch: fitted horizontal over vertical scale. Scored on the two largest lockups.',
        'candidates': table, 'winner': winner,
        'weightsWithFreeLetterWidths': {str(w): row for w, row in weights.items()}, 'weight': weight,
    })
    write('wordmark.json', {
        'text': 'WRLD AI',
        'font': {'family': winner.rsplit(' ', 1)[0], 'weight': weight, 'source': f'github.com/google/fonts/{path}',
                 'version': face.version, 'license': 'SIL Open Font License 1.1',
                 'note': 'Outlines only; the font itself is not shipped.'},
        'width': n2(width), 'height': n2(face.cap),
        'letterSpreadPx': round(float(spread * max(r['width'] for r, _ in placed)), 2),
        'glyphs': glyphs, 'panels': placements,
    })
    print(json.dumps({'winner': winner, 'weight': weight,
                      'iou': {p: v['iou'] for p, v in placements.items()}}, indent=1))


def write(name, data):
    (OUT / name).write_text(json.dumps(data, indent=1) + '\n')


if __name__ == '__main__':
    main()
