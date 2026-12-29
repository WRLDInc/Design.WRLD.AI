// Draws every logo file in assets/logos/svg/ from the traced geometry in source/geometry/.
//
// All coordinates start out in the 512-space of a panel's mark (see scripts/trace/trace_mark.py):
// a lockup is its mark at 512-space size with the wordmark placed as measured on the board.
// A file's viewBox is the bounding box of its artwork, glow included, plus MARGIN on each side;
// app-icon-tile alone is cut square at the edge of its tile, for platform icons.
// Everything is a filled shape: live strokes change weight when a logo is scaled in Illustrator
// or Figma.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const geometry = (name) => json(`source/geometry/${name}.json`);

const tokens = new Map(json('tokens/tokens.json').color.tokens.map((t) => [t.name, t.value]));
const comparison = geometry('comparison').panels;
const samples = geometry('colors').panels.primary;
const wordmark = geometry('wordmark');
const tiles = geometry('tiles');
const solvedPaints = geometry('paints').panels;

const MARGIN = 8;
const WORDMARK_HEIGHT = 256; // cap height of the standalone wordmark files

// One-color modes: token, and the board panel that shows them.
const ONE_COLOR = {
  white: { token: 'white', mark: 'onecolor-white-v', lockup: 'onecolor-white-h' },
  black: { token: 'mark-black', mark: 'onecolor-black-h', lockup: 'onecolor-black-h' },
  darkgrey: { token: 'mono-darkgrey', mark: 'mono-darkgrey', lockup: 'mono-darkgrey' },
  lightgrey: { token: 'mono-lightgrey', mark: 'mono-lightgrey', lockup: 'mono-lightgrey' },
};

// Tokens of the primary mark. core is its shading, as [share of the core radius, token].
// The other color panels have their own in paints.json.
const PRIMARY_PAINTS = {
  'mark-blue': 'mark-blue', 'mark-cyan': 'mark-cyan',
  'mark-spoke-blue': 'mark-spoke-blue', 'mark-spoke-cyan': 'mark-spoke-cyan',
  core: [
    [0, 'mark-core'], [0.3, 'mark-core-30'], [0.4, 'mark-core-40'], [0.5, 'mark-core-50'],
    [0.6, 'mark-core-60'], [0.7, 'mark-core-70'], [0.8, 'mark-core-80'], [0.9, 'mark-core-ring'],
  ],
};
// Glow paints from the shape's edge outwards, as [distance in 512-space, token].
const CORE_GLOW = [
  [3, 'mark-glow'], [6.01, 'mark-glow-2'], [9.01, 'mark-glow-3'], [12.02, 'mark-glow-4'],
  [18.02, 'mark-glow-5'], [24.03, 'mark-glow-6'], [30.04, 'mark-glow-6'], [36.05, 'mark-glow-6'],
  [45.06, 'mark-glow-6'], [60.08, 'mark-glow-6'],
];
const inOnePaint = (name) => samples[name].falloff.map(([distance]) => [distance, name]);
const NODE_GLOW = inOnePaint('mark-glow-node');
const WIDE_GLOW = inOnePaint('mark-glow-wide');

// --- svg helpers -----------------------------------------------------------

function paint(token) {
  const value = tokens.get(token);
  if (typeof value !== 'string' || !value.startsWith('#')) throw new Error(`no artwork token "${token}"`);
  return value;
}

const n2 = (value) => String(Number(value.toFixed(2)) + 0); // + 0 turns -0 into 0
const attributes = (all) => Object.entries(all).map(([key, v]) => ` ${key}="${typeof v === 'number' ? n2(v) : v}"`).join('');
const element = (tag, role, rest) => `<${tag}${role ? ` data-role="${role}"` : ''}${attributes(rest)}/>`;

const at = (x, y) => `${n2(x)} ${n2(y)}`;
// Curves are quarter circles: rounded end points can shift the centre of a half circle visibly.
const quarter = (r, sweep, x, y) => `A${n2(r)} ${n2(r)} 0 0 ${sweep} ${at(x, y)}`;

/** A straight line as a filled bar, with square ends or, for capped lines, round ones. */
function bar(d, line, width, round) {
  const [x1, y1, x2, y2] = [d.x(line.x1), d.y(line.y1), d.x(line.x2), d.y(line.y2)];
  const r = width / 2;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [((x2 - x1) / length) * r, ((y2 - y1) / length) * r]; // half the width, along the line
  const end = (x, y, side) => (round
    ? `${quarter(r, 1, x + side * ux, y + side * uy)} ${quarter(r, 1, x - side * uy, y + side * ux)}`
    : `L${at(x - side * uy, y + side * ux)}`);
  return `M${at(x1 + uy, y1 - ux)} L${at(x2 + uy, y2 - ux)} ${end(x2, y2, 1)} L${at(x1 - uy, y1 + ux)} ${round ? `${end(x1, y1, -1)} ` : ''}Z`;
}

/** A ring as two circles drawn in opposite directions, so any fill rule leaves it open. */
function ringPath(x, y, outer, inner) {
  const circle = (r, sweep) => {
    const side = sweep ? 1 : -1;
    const corners = [[x, y + side * r], [x - r, y], [x, y - side * r], [x + r, y]];
    return `M${at(x + r, y)} ${corners.map((corner) => quarter(r, sweep, ...corner)).join(' ')} Z`;
  };
  return `${circle(outer, 1)} ${circle(inner, 0)}`;
}

/** Collects one file: its artwork, its gradients and the box they fill, in shifted coordinates. */
class Drawing {
  /** box is [x0, y0, x1, y1] of the artwork, in 512-space. */
  constructor(name, box, margin = MARGIN) {
    this.name = name;
    this.box = [box[0] - margin, box[1] - margin, box[2] + margin, box[3] + margin];
    this.x = (value) => value - this.box[0];
    this.y = (value) => value - this.box[1];
    this.defs = [];
    this.body = [];
  }

  /** Adds a gradient and returns its reference. stops are [offset, token, opacity]. */
  gradient(id, tag, rest, stops) {
    const lines = stops.map(([offset, token, opacity]) => element('stop', null, {
      offset, 'stop-color': paint(token),
      // Faint glows need the third decimal.
      ...(opacity === undefined ? {} : { 'stop-opacity': String(Number(opacity.toFixed(3))) }),
    }));
    this.defs.push(`<${tag}${attributes({ id: `${this.name}--${id}`, gradientUnits: 'userSpaceOnUse', ...rest })}>${lines.join('')}</${tag}>`);
    return `url(#${this.name}--${id})`;
  }

  radial(id, x, y, r, stops) {
    return this.gradient(id, 'radialGradient', { cx: this.x(x), cy: this.y(y), r }, stops);
  }

  linear(id, from, to, stops) {
    const ends = { x1: this.x(from[0]), y1: this.y(from[1]), x2: this.x(to[0]), y2: this.y(to[1]) };
    return this.gradient(id, 'linearGradient', ends, stops);
  }

  toString() {
    const size = `0 0 ${n2(this.box[2] - this.box[0])} ${n2(this.box[3] - this.box[1])}`;
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${size}" role="img">`,
      '<title>WRLD.AI</title>',
      ...(this.defs.length ? [`<defs>\n${this.defs.join('\n')}\n</defs>`] : []),
      ...this.body,
      '</svg>\n',
    ].join('\n');
  }
}

const union = (...boxes) => boxes[0].map((_, i) => (i < 2 ? Math.min : Math.max)(...boxes.map((b) => b[i])));
const around = (shapes, extra = 0) => union(...shapes.map(({ x, y, r }) => [x - r - extra, y - r - extra, x + r + extra, y + r + extra]));

function oneColor(mode) {
  if (!ONE_COLOR[mode]) throw new Error(`unknown mode "${mode}"`);
  return paint(ONE_COLOR[mode].token);
}

// --- Catalyst Node ---------------------------------------------------------

/** What a panel's mark is drawn from: its own geometry, or the master at the panel's line weights. */
function catalyst(panel) {
  const own = geometry(`catalyst-node.${panel}`);
  if (comparison[panel].geometry === 'own') return own;
  const { spokeWidth, coreRadius, masterPlacement } = comparison[panel];
  const master = geometry('catalyst-node.master');
  return { ...master, panel, spokeWidth, core: { ...master.core, r: coreRadius }, ...masterPlacement };
}

const glowReach = (falloff) => falloff.at(-1)[0];
const catalystBox = (g, glow) => (glow
  ? union(
    around(g.nodes, glowReach(samples['mark-glow-node'].falloff)),
    around([{ ...g.center, r: g.core.r }], glowReach(samples['mark-glow-wide'].falloff)),
  )
  : around(g.nodes));

/** Gradient stops of a glow around a shape of radius r, with the opacities measured in colors.json. */
export function glowStops(name, paints, r) {
  const { falloff } = samples[name];
  return paints.map(([distance, token]) => {
    const sample = falloff.find(([at]) => at === distance);
    if (!sample) throw new Error(`colors.json has no ${name} sample at distance ${distance}`);
    return [(r + distance) / (r + glowReach(falloff)), token, sample[1]];
  });
}

function drawGlow(d, id, name, paints, { x, y, r }) {
  const reach = r + glowReach(samples[name].falloff);
  return element('circle', 'glow', {
    cx: d.x(x), cy: d.y(y), r: reach, fill: d.radial(id, x, y, reach, glowStops(name, paints, r)),
  });
}

function drawCatalyst(d, g, { mode, glow }) {
  const flat = mode === 'color' ? null : oneColor(mode);
  const paints = solvedPaints[g.panel] ?? PRIMARY_PAINTS;
  if (glow) {
    d.body.push(drawGlow(d, 'wide-glow', 'mark-glow-wide', WIDE_GLOW, { ...g.center, r: g.core.r }));
    d.body.push(...g.nodes.map((n, i) => drawGlow(d, `node-glow-${i + 1}`, 'mark-glow-node', NODE_GLOW, n)));
    d.body.push(drawGlow(d, 'core-glow', 'mark-glow', CORE_GLOW, { ...g.center, r: g.core.r }));
  }
  d.body.push(...g.nodes.map((n) => element('path', 'spoke', {
    fill: flat ?? paint(paints[n.color.replace('mark-', 'mark-spoke-')]),
    d: bar(d, { x1: n.x1, y1: n.y1, x2: n.x, y2: n.y }, g.spokeWidth),
  })));
  d.body.push(...g.nodes.map((n) => element('circle', 'node', {
    cx: d.x(n.x), cy: d.y(n.y), r: n.r, fill: flat ?? paint(paints[n.color]),
  })));
  const { x, y } = g.center;
  const fill = flat ?? d.radial('core', x, y, g.core.r, paints.core);
  d.body.push(element('circle', 'core', { cx: d.x(x), cy: d.y(y), r: g.core.r, fill }));
}

/** The Catalyst Node alone. mode: color, white, black, darkgrey or lightgrey. */
export function renderMark(g, { mode, glow }, name = `catalyst-node-${mode}`) {
  return markDrawing(g, { mode, glow }, name).toString();
}

function markDrawing(g, options, name) {
  const d = new Drawing(name, catalystBox(g, options.glow));
  drawCatalyst(d, g, options);
  return d;
}

// --- wordmark --------------------------------------------------------------

const GRADIENT_TOKENS = { 'lockup-v': 'wordmark-v', 'lockup-h-gradient': 'wordmark-gradient' };
const LETTER_TOKENS = { WRLD: 'wordmark-h-wrld', A: 'wordmark-h-a', I: 'wordmark-h-i' };

/** The six letters stretched over rect, painted as the panel shows them or in one color. */
function drawWordmark(d, rect, mode, panel) {
  let fills;
  if (mode !== 'color') {
    fills = () => oneColor(mode);
  } else if (GRADIENT_TOKENS[panel]) {
    const stops = wordmark.panels[panel].stops.map(([offset], i) => [offset, `${GRADIENT_TOKENS[panel]}-${i + 1}`]);
    const url = d.linear('wordmark', [rect.x, rect.y], [rect.x + rect.width, rect.y], stops);
    fills = () => url;
  } else {
    fills = (char) => paint(Object.entries(LETTER_TOKENS).find(([chars]) => chars.includes(char))[1]);
  }
  const x = (value) => n2(d.x(rect.x + (value / wordmark.width) * rect.width));
  const y = (value) => n2(d.y(rect.y + (value / wordmark.height) * rect.height));
  d.body.push(...wordmark.glyphs.map((glyph) => element('path', 'letter', {
    fill: fills(glyph.char),
    d: glyph.d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, px, py) => `${x(Number(px))} ${y(Number(py))}`),
  })));
}

const rectBox = ({ x, y, width, height }) => [x, y, x + width, y + height];

/** The wordmark alone. mode: gradient, white, black, darkgrey or lightgrey. */
export function renderWordmark(mode) {
  return wordmarkDrawing(mode, wordmarkPanel(mode)).toString();
}

function wordmarkPanel(mode) {
  if (mode === 'gradient') return 'lockup-h-gradient';
  oneColor(mode);
  return ONE_COLOR[mode].mark;
}

function wordmarkDrawing(mode, panel) {
  const { width, height } = wordmark.panels[panel].rect;
  const rect = { x: 0, y: 0, width: (width / height) * WORDMARK_HEIGHT, height: WORDMARK_HEIGHT };
  const d = new Drawing(`wordmark-${mode}`, rectBox(rect));
  drawWordmark(d, rect, mode === 'gradient' ? 'color' : mode, panel);
  return d;
}

function lockupDrawing(name, panel, mode) {
  const g = catalyst(panel);
  const board = wordmark.panels[panel].rect;
  const rect = {
    x: (board.x - g.boardOrigin.x) * g.boardScale, y: (board.y - g.boardOrigin.y) * g.boardScale,
    width: board.width * g.boardScale, height: board.height * g.boardScale,
  };
  const d = new Drawing(name, union(catalystBox(g, false), rectBox(rect)));
  drawCatalyst(d, g, { mode, glow: false });
  drawWordmark(d, rect, mode, panel);
  return d;
}

// --- Radial Burst ----------------------------------------------------------

function drawBurst(d, g) {
  const { x, y } = g.center;
  const outer = g.ring.r + g.ring.width / 2;
  let ringPaint;
  let spokePaint;
  if (g.colors) {
    const [inner, reach] = g.spokeReach;
    const along = Object.fromEntries(['blue', 'cyan', 'violet'].map((hue) => [`burst-spoke-${hue}`, d.radial(
      `spoke-${hue}`, x, y, reach,
      [[inner / reach, `burst-spoke-${hue}-inner`], [1, `burst-spoke-${hue}-outer`]],
    )]));
    const [dx, dy] = g.ring.direction.map((v) => v * outer);
    ringPaint = d.linear('ring', [x - dx, y - dy], [x + dx, y + dy], [[0, 'burst-ring-start'], [1, 'burst-ring-end']]);
    spokePaint = (color) => along[color];
  } else {
    ringPaint = paint(g.ring.color);
    spokePaint = paint;
  }
  d.body.push(...g.spokes.map((s) => element('path', 'spoke', {
    fill: spokePaint(s.color), d: bar(d, s, g.spokeWidth, g.spokeCap === 'round'),
  })));
  d.body.push(...g.nodes.map((n) => {
    const [cx, cy] = [d.x(n.x), d.y(n.y)];
    if (n.shape === 'circle') return element('circle', 'node', { cx, cy, r: n.r, fill: paint(n.color) });
    const turn = n.angle % 90; // a square looks the same every quarter turn
    return element('rect', 'node', {
      x: cx - n.r, y: cy - n.r, width: 2 * n.r, height: 2 * n.r, rx: n.corner, fill: paint(n.color),
      ...(turn ? { transform: `rotate(${turn} ${n2(cx)} ${n2(cy)})` } : {}),
    });
  }));
  d.body.push(element('path', 'ring', { fill: ringPaint, d: ringPath(d.x(x), d.y(y), outer, outer - g.ring.width) }));
}

function burstDrawing(name, panel) {
  const g = geometry(`radial-burst.${panel}`);
  const d = new Drawing(name, around(g.nodes));
  drawBurst(d, g);
  return d;
}

function avatarDrawing(name) {
  const g = geometry('radial-burst.avatar');
  const { x, y, r, haze } = g.disc;
  const d = new Drawing(name, around([g.disc]));
  const fill = d.linear('disc', [x, y - r], [x, y + r], [[0, 'mark-disc-start'], [1, 'mark-disc-end']]);
  d.body.push(element('circle', 'disc', { cx: d.x(x), cy: d.y(y), r, fill }));
  const reach = haze.at(-1)[0];
  const stops = haze.map(([distance, opacity]) => [distance / reach, 'mark-disc-haze', opacity]);
  const { x: cx, y: cy } = g.center;
  d.body.push(element('circle', 'glow', { cx: d.x(cx), cy: d.y(cy), r: reach, fill: d.radial('haze', cx, cy, reach, stops) }));
  drawBurst(d, g);
  return d;
}

// --- tiles -----------------------------------------------------------------

/** Tile face on top of a slightly larger tile that shows as its border. */
function drawTile(d, t, face, border) {
  for (const [role, inset, fill] of [['border', 0, border], ['tile', t.borderWidth, face]]) {
    d.body.push(element('rect', role, {
      x: d.x(t.x + inset), y: d.y(t.y + inset), width: t.width - 2 * inset, height: t.height - 2 * inset,
      rx: t.corner - inset, fill,
    }));
  }
}

function faviconDrawing(name) {
  const t = tiles.favicon;
  const d = new Drawing(name, rectBox(t));
  drawTile(d, t, paint('favicon-tile'), paint('favicon-tile-border'));
  drawBurst(d, geometry('radial-burst.favicon'));
  return d;
}

/** The app icon's tile and mark. behind adds whatever lies under the tile. */
function drawAppTile(d, t, behind = () => {}) {
  const [x0, y0, , y1] = rectBox(t);
  const { from, to, stops } = t.faceGradient;
  const face = d.linear('face', from, to, stops.map((offset, i) => [offset, `mark-tile-${i + 1}`]));
  const border = d.linear('border', [x0, y0], [x0, y1], [[0, 'mark-tile-border-start'], [1, 'mark-tile-border-end']]);
  behind();
  drawTile(d, t, face, border);
  drawCatalyst(d, catalyst('app-icon'), { mode: 'color', glow: false });
}

function appIconDrawing(name) {
  const t = tiles['app-icon'];
  const reach = 2.75 * t.glow.sigma; // where the glow falls below 1/500
  const [x0, y0, x1, y1] = rectBox(t);
  const d = new Drawing(name, [x0 - reach, y0 - reach, x1 + reach, y1 + reach]);
  drawAppTile(d, t, () => {
    const area = { x: 0, y: 0, width: d.x(d.box[2]), height: d.y(d.box[3]) };
    d.defs.push(`<filter${attributes({
      id: `${name}--glow`, filterUnits: 'userSpaceOnUse', ...area, 'color-interpolation-filters': 'sRGB',
    })}><feGaussianBlur${attributes({ stdDeviation: t.glow.sigma })}/></filter>`);
    d.body.push(element('rect', 'glow', {
      x: d.x(t.x), y: d.y(t.y), width: t.width, height: t.height, rx: t.corner,
      fill: paint('mark-tile-glow'), 'fill-opacity': t.glow.opacity, filter: `url(#${name}--glow)`,
    }));
  });
  return d;
}

/** A square as wide as the tile's longer side, the tile centred in it, and no glow. */
function appTileDrawing(name) {
  const t = tiles['app-icon'];
  const side = Math.max(t.width, t.height);
  const [x, y] = [t.x - (side - t.width) / 2, t.y - (side - t.height) / 2];
  const d = new Drawing(name, [x, y, x + side, y + side], 0);
  drawAppTile(d, t);
  return d;
}

// --- files -----------------------------------------------------------------

/** Every logo file: its name, the board panel it comes from, and its drawing. */
function drawings() {
  const list = [];
  const add = (panel, drawing) => list.push({ name: drawing.name, panel, drawing });

  add('primary', markDrawing(catalyst('primary'), { mode: 'color', glow: true }, 'catalyst-node-color'));
  add('lockup-h', lockupDrawing('lockup-horizontal-color', 'lockup-h', 'color'));
  for (const [mode, { mark, lockup }] of Object.entries(ONE_COLOR)) {
    add(mark, markDrawing(catalyst(mark), { mode, glow: false }, `catalyst-node-${mode}`));
    add(lockup, lockupDrawing(`lockup-horizontal-${mode}`, lockup, mode));
  }
  for (const mode of ['gradient', ...Object.keys(ONE_COLOR)]) add(wordmarkPanel(mode), wordmarkDrawing(mode, wordmarkPanel(mode)));
  add('lockup-v', lockupDrawing('lockup-vertical-color', 'lockup-v', 'color'));
  add('onecolor-white-v', lockupDrawing('lockup-vertical-white', 'onecolor-white-v', 'white'));
  add('lockup-h-gradient', lockupDrawing('lockup-vertical-gradient', 'lockup-h-gradient', 'color'));
  add('favicon', burstDrawing('radial-burst-white', 'favicon'));
  add('avatar', burstDrawing('radial-burst-color', 'avatar'));
  add('app-icon', appIconDrawing('app-icon'));
  add('app-icon', appTileDrawing('app-icon-tile'));
  add('avatar', avatarDrawing('social-avatar'));
  add('favicon', faviconDrawing('favicon'));
  return list;
}

/** Every logo file as { name, panel, source }. */
export const renderAll = () => drawings().map(({ name, panel, drawing }) => ({ name, panel, source: drawing.toString() }));

/** Board rectangle each viewBox covers, for comparing a file with its panel. */
function placements() {
  const entries = drawings().filter(({ name }) => !name.startsWith('wordmark-')).map(({ name, panel, drawing }) => {
    const { boardOrigin: { x, y }, boardScale } = comparison[panel] ? catalyst(panel) : geometry(`radial-burst.${panel}`);
    return [name, { panel, rect: drawing.box.map((v, i) => Number(((i % 2 ? y : x) + v / boardScale).toFixed(4))) }];
  });
  return Object.fromEntries(entries);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const folder = new URL('assets/logos/svg/', root);
  mkdirSync(folder, { recursive: true });
  const files = renderAll();
  for (const { name, source } of files) writeFileSync(new URL(`${name}.svg`, folder), source);
  const lines = Object.entries(placements()).map(([name, value]) => `  ${JSON.stringify(name)}: ${JSON.stringify(value)}`);
  writeFileSync(new URL('source/geometry/placements.json', root), `{\n${lines.join(',\n')}\n}\n`);
  console.log(`${files.length} files in ${fileURLToPath(folder)}`);
}
