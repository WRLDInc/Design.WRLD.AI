#!/usr/bin/env python3
"""Measure the rounded tiles behind the app icon and the favicon on the brand board.

    python3 trace_tiles.py

Writes source/geometry/tiles.json. Needs the geometry of both marks, because the tiles are
stored in the 512-space of the mark they carry (see trace_mark.py).

Method
    Tile and border are fitted to the pixels within 4 px of the tile's edge, and their paints
    solved together (shapes.unmix). The app icon's face is a gradient, sampled wherever the
    mark leaves it bare. Its glow is the tile's own outline, blurred: one Gaussian reproduces
    it down to the board's noise.
"""
import json

import cv2
import numpy as np
from scipy.optimize import least_squares

from shapes import box, cover, fine_grid, to_pixels, unmix
from trace_mark import LUMA, OUT, load_board, to_hex, write_json

# A window around each tile without text or rules, and a rough centre, half size and corner.
TILES = {
    'app-icon': {'geometry': 'catalyst-node.app-icon.json', 'window': (1092, 247, 1282, 418),
                 'start': (1187.2, 336.8, 64, 24, 2)},
    'favicon': {'geometry': 'radial-burst.favicon.json', 'window': (1125, 602, 1250, 727),
                'start': (1187.5, 664.4, 53, 20, 1.2)},
}
FACE_STOPS = np.linspace(0, 1, 5)


def fit_tile(rgb, start):
    """(x, y, 0, half width, half height, corner), border width, and the border's paints."""
    signal = rgb @ LUMA
    yy, xx = np.mgrid[0:signal.shape[0], 0:signal.shape[1]]
    x, y, half, corner, border = start
    grid = fine_grid(xx[0], yy[:, 0])
    near = np.abs(box(x, y, 0, half, half, corner)(xx, yy) + 1) < 4
    across, down = (grid[0] - x) / half, (grid[1] - y) / half

    def layers(p):
        distance = box(p[0], p[1], 0, p[2], p[3], p[4])(*grid)
        outer, inner = cover(distance), cover(distance + p[5])
        line, outside = outer - inner, 1 - outer
        return [line, line * down, inner, inner * down, inner * across, outside, outside * np.clip(distance, 0, 6)]

    def misfit(p):
        basis = np.stack([to_pixels(layer, abs(p[6]))[near] for layer in layers(p)], 1)
        return (basis @ np.linalg.lstsq(basis, signal[near], rcond=None)[0] - signal[near]) / 50

    fit = least_squares(misfit, [x, y, half, half, corner, border, 0.25], x_scale=[0.2, 0.2, 0.2, 0.2, 1, 0.2, 0.1],
                        diff_step=1e-3, loss='soft_l1', f_scale=0.1).x
    paints, _, error = unmix(rgb, layers(fit), near, abs(fit[6]))
    return (fit[0], fit[1], 0, *fit[2:5]), fit[5], paints[0], paints[1], error


def bare_face(shape, tile, border, g, to_crop):
    """Pixels on the tile's face and clear of the mark's paint, blur and halo."""
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]]
    clear = box(*tile)(xx, yy) < -border - 1.5
    unit = 1 / g['boardScale']
    for n in g['nodes']:
        x, y = to_crop((n['x'], n['y']))
        clear &= np.hypot(xx - x, yy - y) > n['r'] * unit + 3
    centre = to_crop((g['center']['x'], g['center']['y']))
    if 'core' in g:
        clear &= np.hypot(xx - centre[0], yy - centre[1]) > g['coreGap'] * unit + 6
        for n in g['nodes']:
            a, b = np.array(to_crop((n['x1'], n['y1']))), np.array(to_crop((n['x'], n['y'])))
            t = np.clip(((xx - a[0]) * (b - a)[0] + (yy - a[1]) * (b - a)[1]) / ((b - a) ** 2).sum(), 0, 1)
            clear &= np.hypot(xx - a[0] - t * (b - a)[0], yy - a[1] - t * (b - a)[1]) > 3
    else:  # the burst fills its circle
        clear &= np.hypot(xx - centre[0], yy - centre[1]) > 256 * unit + 1
    return clear


def fit_face(rgb, clear, tile):
    """Linear gradient of the face: (x1, y1, x2, y2) in crop pixels, and colors at FACE_STOPS."""
    ys, xs = np.nonzero(clear)
    plane = np.stack([np.ones(len(xs)), xs - tile[0], ys - tile[1]], 1)
    slope = np.linalg.lstsq(plane, rgb[clear] @ LUMA, rcond=None)[0][1:]
    direction = -slope / np.hypot(*slope)  # from light to dark
    reach = abs(direction[0]) * (tile[3] - tile[5]) + abs(direction[1]) * (tile[4] - tile[5]) + tile[5]
    offset = ((xs - tile[0]) * direction[0] + (ys - tile[1]) * direction[1]) / reach / 2 + 0.5
    hats = np.stack([np.interp(offset, FACE_STOPS, row) for row in np.eye(len(FACE_STOPS))], 1)
    colors = np.linalg.lstsq(hats, rgb[clear], rcond=None)[0]
    ends = [np.array(tile[:2]) + side * reach * direction for side in (-1, 1)]
    return ends, colors


def fit_glow(rgb, tile, ground):
    """The blurred outline: (sigma in px, opacity, paint, rms error in levels)."""
    yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
    keep = box(*tile)(xx, yy) > 1.5
    pad = 80
    outline = np.clip(0.5 - box(*tile)(*np.meshgrid(np.arange(-pad, rgb.shape[1] + pad),
                                                    np.arange(-pad, rgb.shape[0] + pad))), 0, 1)
    extra, best = rgb[keep] - ground, None
    for sigma in np.arange(8, 25, 0.25):
        blurred = cv2.GaussianBlur(outline, (0, 0), sigma)[pad:-pad, pad:-pad][keep]
        strength = blurred @ extra / (blurred @ blurred)
        error = np.sqrt(((np.outer(blurred, strength) - extra) ** 2).mean())
        if best is None or error < best[1]:
            best = sigma, error, strength
    sigma, error, strength = best
    opacity = float((strength / (255 - ground)).max())
    return sigma, opacity, ground + strength / opacity, error


def main():
    board = load_board()
    ground = np.median(board[640:690, 1255:1300], axis=(0, 1))  # bare board beside the panels
    n3 = lambda v: round(float(v), 3)
    tiles = {}
    for panel_id, spec in TILES.items():
        x0, y0, x1, y1 = spec['window']
        rgb = board[y0:y1, x0:x1]
        g = json.loads((OUT / spec['geometry']).read_text())
        origin, scale = np.array([g['boardOrigin']['x'], g['boardOrigin']['y']]), g['boardScale']
        corner = np.array([x0, y0]) + 0.5  # crop pixel centres -> board
        to_crop = lambda xy: np.asarray(xy) / scale + origin - corner
        to_units = lambda xy: [n3(v) for v in (np.asarray(xy) + corner - origin) * scale]

        x, y, half, radius, border = spec['start']
        tile, border, line, line_slope, error = fit_tile(rgb, (x - corner[0], y - corner[1], half, radius, border))
        clear = bare_face(rgb.shape, tile, border, g, to_crop)
        left, top = to_units((tile[0] - tile[3], tile[1] - tile[4]))
        entry = {'x': left, 'y': top, 'width': n3(2 * tile[3] * scale), 'height': n3(2 * tile[4] * scale),
                 'corner': n3(tile[5] * scale), 'borderWidth': n3(border * scale)}
        if panel_id == 'app-icon':
            ends, face = fit_face(rgb, clear, tile)
            entry['faceGradient'] = {'from': to_units(ends[0]), 'to': to_units(ends[1]),
                                     'stops': [n3(v) for v in FACE_STOPS]}
            sigma, opacity, paint, glow_error = fit_glow(rgb, tile, ground)
            entry['glow'] = {'sigma': n3(sigma * scale), 'opacity': n3(opacity)}
            entry['colors'] = {
                **{f'mark-tile-{i + 1}': to_hex(c) for i, c in enumerate(face)},
                'mark-tile-border-start': to_hex(line - line_slope),
                'mark-tile-border-end': to_hex(line + line_slope),
                'mark-tile-glow': to_hex(paint),
            }
            print(f'app-icon glow: sigma {sigma} px, opacity {opacity:.3f}, rms error {glow_error:.2f} levels')
        else:
            entry['colors'] = {'favicon-tile': to_hex(np.median(rgb[clear], axis=0)), 'favicon-tile-border': to_hex(line)}
        tiles[panel_id] = entry
        print(f'{panel_id}: {2 * tile[3]:.2f} x {2 * tile[4]:.2f} px, corner {tile[5]:.2f}, border {border:.2f}, '
              f'rms error {error:.1f} levels')
    write_json('tiles.json', tiles)


if __name__ == '__main__':
    main()
