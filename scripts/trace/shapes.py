"""Rounded boxes, discs and rings: signed distance, rendering as the board shows them, fitting.

Shared by trace_burst.py and trace_tiles.py. Coordinates are pixel centres, as in
trace_mark.py: pixel i covers [i - 0.5, i + 0.5].
"""
import cv2
import numpy as np
from scipy.optimize import least_squares

from trace_mark import SUB

PAD = 2  # extra pixels rendered around the wanted ones, for the blur


def box(x, y, angle, half_length, half_width, corner):
    """Distance to the outline of a rotated rounded box, negative inside.

    corner = half_width gives a capsule, and half_length = half_width = corner a disc.
    """
    cos, sin = np.cos(angle), np.sin(angle)

    def distance(px, py):
        dx, dy = px - x, py - y
        u = np.abs(dx * cos + dy * sin) - half_length + corner
        v = np.abs(dy * cos - dx * sin) - half_width + corner
        return np.hypot(np.maximum(u, 0), np.maximum(v, 0)) + np.minimum(np.maximum(u, v), 0) - corner
    return distance


def disc(x, y, r):
    return lambda px, py: np.hypot(px - x, py - y) - r


def ring(x, y, r, width):
    """r is the middle of the stroke."""
    return lambda px, py: np.abs(np.hypot(px - x, py - y) - r) - width / 2


def fine_grid(xs, ys):
    """Subsample positions of the pixels xs x ys (consecutive integers) with PAD around them."""
    fine = lambda v: v[0] - PAD - 0.5 + (np.arange((len(v) + 2 * PAD) * SUB) + 0.5) / SUB
    return np.meshgrid(fine(xs), fine(ys))


def cover(distance):
    """Coverage of the subsamples, antialiased."""
    return np.clip(0.5 - distance * SUB, 0, 1)


def to_pixels(fine, blur):
    """Subsamples -> pixels: blurred like the board, then averaged."""
    if blur > 0.01:
        fine = cv2.GaussianBlur(fine, (0, 0), blur * SUB)
    height, width = fine.shape[0] // SUB, fine.shape[1] // SUB
    return fine.reshape(height, SUB, width, SUB).mean((1, 3))[PAD:-PAD, PAD:-PAD]


def fit_shape(signal, shape, start, steps, reach, along=None):
    """Least-squares shape on the pixels within reach px of its first guess.

    shape(p) gives the distance function; the last entry of p is the blur. Paint and ground
    are solved exactly at every step, with a paint slope along `along(xx, yy)` if given.
    Returns (p, paint).
    """
    yy, xx = np.mgrid[0:signal.shape[0], 0:signal.shape[1]]
    keep = shape(start)(xx, yy) < reach
    rows, cols = np.nonzero(keep)
    window = np.s_[rows.min():rows.max() + 1, cols.min():cols.max() + 1]
    keep, pixels = keep[window], signal[window][keep[window]]
    grid = fine_grid(xx[window][0], yy[window][:, 0])
    slope = along(xx, yy)[window][keep] if along else None

    def solve(p):
        seen = to_pixels(cover(shape(p)(*grid)), abs(p[-1]))[keep]
        basis = np.stack([seen, np.ones_like(seen)] + ([seen * slope] if along else []), 1)
        level = np.linalg.lstsq(basis, pixels, rcond=None)[0]
        return basis @ level - pixels, level[0]

    contrast = np.ptp(pixels)
    fit = least_squares(lambda p: solve(p)[0] / contrast, start, x_scale=steps, diff_step=1e-3,
                        loss='soft_l1', f_scale=0.05, max_nfev=40)
    return fit.x, solve(fit.x)[1]


# --- colors -----------------------------------------------------------------

def unmix(rgb, layers, keep, blur, chroma_blurs=np.arange(0.4, 2.01, 0.1)):
    """Paint of every layer, solved jointly from all pixels in keep.

    layers are fine coverage maps that together describe the picture. The JPG stores chroma
    at half resolution, so a thin shape shows its true color nowhere, but its luma and its
    blurred chroma are both linear in the paints. The chroma blur is the one that fits best.
    Returns (paints as RGB rows, chroma blur, rms error in levels).
    """
    ycc = np.array([[0.299, 0.587, 0.114], [-0.168736, -0.331264, 0.5], [0.5, -0.418688, -0.081312]])
    seen = rgb[keep] @ ycc.T

    def solve(sigma, channels):
        basis = np.stack([to_pixels(layer, sigma)[keep] for layer in layers], 1)
        paint = np.linalg.lstsq(basis, seen[:, channels], rcond=None)[0]
        return paint, basis @ paint - seen[:, channels]

    luma, luma_rest = solve(blur, [0])
    tries = [(sigma, *solve(sigma, [1, 2])) for sigma in chroma_blurs]
    sigma, chroma, chroma_rest = min(tries, key=lambda t: (t[2] ** 2).sum())
    rest = np.hstack([luma_rest, chroma_rest]) @ np.linalg.inv(ycc).T
    return np.hstack([luma, chroma]) @ np.linalg.inv(ycc).T, float(sigma), float(np.sqrt((rest ** 2).mean()))
