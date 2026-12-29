#!/usr/bin/env python3
"""Exports every logo SVG as PNG, and the favicon set, from assets/logos/svg/.

    python3 scripts/export_pngs.py

Needs resvg_py and Pillow. Run it after `npm run marks`; the output is committed.
"""
import io
import json
import re
import shutil
from pathlib import Path

import resvg_py
from PIL import Image

LOGOS = Path(__file__).resolve().parents[1] / 'assets' / 'logos'
SVG, PNG, FAVICONS = LOGOS / 'svg', LOGOS / 'png', LOGOS / 'favicons'
SIZES = (512, 1024, 2048)  # longest side
TAB_SIZES = (16, 32, 48)
GROUND = '#0F0F0F'


def view_box(svg):
    return [float(v) for v in re.search(r'viewBox="([^"]+)"', svg)[1].split()]


def render(svg, longest, background=None):
    """The SVG as an RGBA image whose longest side is `longest` pixels."""
    _, _, width, height = view_box(svg)
    scale = longest / max(width, height)
    # State the pixel size: left to the viewBox, resvg rounds it to whole units before scaling.
    sized = svg.replace('<svg ', f'<svg width="{round(width * scale)}" height="{round(height * scale)}" ', 1)
    png = resvg_py.svg_to_bytes(svg_string=sized, background=background)
    return Image.open(io.BytesIO(bytes(png))).convert('RGBA')


def encode(image):
    data = io.BytesIO()
    image.save(data, 'PNG', optimize=True)
    return data.getvalue()


def smallest_png(image):
    """The smallest PNG of an RGBA image that keeps every pixel exactly."""
    candidates = [image]
    colors = image.getcolors(256)
    if colors:  # few enough for a palette, one entry per color and alpha
        palette = [color for _, color in colors]
        index = {color: i for i, color in enumerate(palette)}
        indexed = Image.new('P', image.size)
        indexed.putpalette([channel for color in palette for channel in color], 'RGBA')
        indexed.putdata([index[color] for color in image.get_flattened_data()])
        candidates.append(indexed)
    red, green, blue, alpha = image.split()
    if red.tobytes() == green.tobytes() == blue.tobytes():
        candidates.append(Image.merge('LA', (red, alpha)))
    encoded = [encode(candidate) for candidate in candidates]
    for data in sorted(encoded, key=len):
        if Image.open(io.BytesIO(data)).convert('RGBA').tobytes() == image.tobytes():
            return data
    raise SystemExit('no lossless encoding')


def tile_cut(svg):
    """favicon.svg reframed to a square at its tile's outer edge, so the tab icon fills its box."""
    tile = re.search(r'<rect data-role="border" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"', svg)
    x, y, width, height = (float(v) for v in tile.groups())
    side = max(width, height)
    box = f'{x - (side - width) / 2} {y - (side - height) / 2} {side} {side}'
    return re.sub(r'viewBox="[^"]+"', f'viewBox="{box}"', svg, count=1)


def export_logos():
    shutil.rmtree(PNG, ignore_errors=True)  # a renamed logo must not leave its old PNGs
    PNG.mkdir()
    for source in sorted(SVG.glob('*.svg')):
        svg = source.read_text()
        for size in SIZES:
            (PNG / f'{source.stem}-{size}.png').write_bytes(smallest_png(render(svg, size)))


def export_favicons():
    FAVICONS.mkdir(exist_ok=True)
    shutil.copyfile(SVG / 'favicon.svg', FAVICONS / 'favicon.svg')
    tab = tile_cut((SVG / 'favicon.svg').read_text())
    images = {size: render(tab, size) for size in TAB_SIZES}
    for size, image in images.items():
        (FAVICONS / f'favicon-{size}x{size}.png').write_bytes(smallest_png(image))
    # Pillow takes each listed size from the image of that size; the base has to be the largest.
    images[48].save(FAVICONS / 'favicon.ico', format='ICO', sizes=[(s, s) for s in TAB_SIZES],
                    append_images=[images[16], images[32]])

    # Home screens draw their own corners: opaque and full-bleed, saved as plain RGB.
    tile = (SVG / 'app-icon-tile.svg').read_text()
    for name, size in (('apple-touch-icon', 180), ('android-chrome-192x192', 192), ('android-chrome-512x512', 512)):
        render(tile, size, GROUND).convert('RGB').save(FAVICONS / f'{name}.png', optimize=True)

    manifest = {
        'name': 'WRLD.AI Design',
        'short_name': 'WRLD.AI',
        'icons': [
            {'src': f'android-chrome-{s}x{s}.png', 'sizes': f'{s}x{s}', 'type': 'image/png'} for s in (192, 512)
        ],
        'theme_color': GROUND,
        'background_color': GROUND,
    }
    (FAVICONS / 'site.webmanifest').write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    export_logos()
    export_favicons()
    for folder in (PNG, FAVICONS):
        files = list(folder.iterdir())
        print(f'{len(files)} files, {sum(f.stat().st_size for f in files) / 1024:.0f} KiB in {folder}')
