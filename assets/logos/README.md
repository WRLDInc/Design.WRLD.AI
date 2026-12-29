# Logo files

Every WRLD.AI logo file and what it is for. The rules for marks, clear space and minimum size are in [the brand book](../../README.md).

Three things to know first:

- The drawn wordmark reads WRLD AI. In text, write `WRLD.AI`.
- Color files are drawn for near-black grounds. On light, use black or dark grey.
- The Catalyst Node and the Radial Burst are two marks with two jobs. Never swap or merge them.

## Folders

| Folder | Contents |
| --- | --- |
| `svg/` | The master files. Use these first |
| `png/` | Each SVG as a transparent PNG, 512, 1024 and 2048 px on its longest side, named `<name>-<size>.png` |
| `favicons/` | The browser and home screen icon set |

## Catalyst Node, the primary mark

Sixteen nodes on uneven spokes. The unevenness is the design, so never even it out.

| File | Use on | For |
| --- | --- | --- |
| `svg/catalyst-node-color.svg` | Near-black only | The mark at large sizes. It has a glow |
| `svg/catalyst-node-white.svg` | Dark | One-color use |
| `svg/catalyst-node-black.svg` | Light | One-color use |
| `svg/catalyst-node-darkgrey.svg` | Light, or dark as a watermark | Quiet use |
| `svg/catalyst-node-lightgrey.svg` | Dark | Quiet use |

## Horizontal lockups

The default logo. Smallest width 120px.

| File | Use on | For |
| --- | --- | --- |
| `svg/lockup-horizontal-color.svg` | Near-black | First choice on dark |
| `svg/lockup-horizontal-white.svg` | Dark | One-color use |
| `svg/lockup-horizontal-black.svg` | Light | First choice on light |
| `svg/lockup-horizontal-darkgrey.svg` | Light, or dark as a watermark | Quiet use |
| `svg/lockup-horizontal-lightgrey.svg` | Dark | Quiet use |

## Vertical lockups

For tall or centered spaces. There is no version for light grounds. Use the horizontal black lockup there.

| File | Use on | For |
| --- | --- | --- |
| `svg/lockup-vertical-color.svg` | Near-black | First choice |
| `svg/lockup-vertical-gradient.svg` | Near-black | A separate drawing with a smaller wordmark, 1.72 times as wide as the mark (2.02 times in the color version). It has the proportions of the white version, and a smoother run from blue to turquoise |
| `svg/lockup-vertical-white.svg` | Dark | One-color use |

## Wordmarks

The name alone, for a page or slide that already shows the Catalyst Node.

| File | Use on |
| --- | --- |
| `svg/wordmark-gradient.svg` | Near-black |
| `svg/wordmark-white.svg` | Dark |
| `svg/wordmark-black.svg` | Light |
| `svg/wordmark-darkgrey.svg` | Light, or dark as a watermark |
| `svg/wordmark-lightgrey.svg` | Dark |

## App icon: Catalyst Node on a tile

| File | For |
| --- | --- |
| `svg/app-icon.svg` | Showing the icon on a dark page or slide. It has an ultraviolet glow and a wide margin |
| `svg/app-icon-tile.svg` | The tile alone, square, no glow, transparent corners |

## Radial Burst: social avatar and favicon only

| File | For |
| --- | --- |
| `svg/social-avatar.svg` | Social profile pictures. Upload the PNG |
| `svg/favicon.svg` | The favicon tile, with a small margin |
| `svg/radial-burst-color.svg` | The burst from the avatar, without its disc. Only for making avatar sizes, on dark |
| `svg/radial-burst-white.svg` | The burst from the favicon, without its tile. Only for making favicon sizes, on dark |

## Favicon set

| File | Size | Mark |
| --- | --- | --- |
| `favicons/favicon.svg` | Any | Radial Burst |
| `favicons/favicon.ico` | 16, 32 and 48 px | Radial Burst |
| `favicons/favicon-16x16.png` | 16 px | Radial Burst |
| `favicons/favicon-32x32.png` | 32 px | Radial Burst |
| `favicons/favicon-48x48.png` | 48 px | Radial Burst |
| `favicons/apple-touch-icon.png` | 180 px | Catalyst Node tile, opaque |
| `favicons/android-chrome-192x192.png` | 192 px | Catalyst Node tile, opaque |
| `favicons/android-chrome-512x512.png` | 512 px | Catalyst Node tile, opaque |
| `favicons/site.webmanifest` | | Lists the two android-chrome icons |

With the set copied to the root of your site:

```html
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
```

**Known limit:** at 16 px the Radial Burst favicon does not resolve its 16 spokes and reads as a soft disc on the dark tile; 32 px and up is legible. The board's own favicon panel is the source.

"The board" is the brand board these marks were traced from. It is not in this repository.

## Good to know

- **The files are generated.** `npm run marks` draws the SVGs and `python3 scripts/export_pngs.py` makes the PNGs and favicons. Do not edit any of them by hand.
- **Marks differ slightly between files.** Each large version follows its own drawing on the board. The small horizontal lockups, and the black and grey marks that come from them, are redrawn from one master mark. So do not swap the mark in one lockup for the mark from another file.
- **Everything is a filled shape.** There are no live strokes, so line weight stays right when you scale a file in Illustrator or Figma.
- **Colors are part of the artwork.** The paints are the `mark-*`, `burst-*`, `wordmark-*` and `mono-*` tokens, and they are not interface colors.
- **Wordmark letterforms** are outlined from Roboto, SIL Open Font License 1.1. You do not need Roboto installed.
