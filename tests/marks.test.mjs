import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path));
const svg = (name) => read(`assets/logos/svg/${name}.svg`);
const tokens = new Map(json('tokens/tokens.json').color.tokens.map((t) => [t.name, t]));

const MODES = ['white', 'black', 'darkgrey', 'lightgrey'];
const FILES = [
  ...['color', ...MODES].map((mode) => `catalyst-node-${mode}`),
  ...['gradient', ...MODES].map((mode) => `wordmark-${mode}`),
  ...['color', ...MODES].map((mode) => `lockup-horizontal-${mode}`),
  ...['color', 'white', 'gradient'].map((mode) => `lockup-vertical-${mode}`),
  'radial-burst-white', 'radial-burst-color', 'app-icon', 'app-icon-tile', 'social-avatar', 'favicon',
];

/** Attributes of every element with this data-role, in document order. */
function elements(source, role) {
  return [...source.matchAll(new RegExp(`<(\\w+) data-role="${role}"([^>]*)>`, 'g'))].map(([, tag, rest]) => ({
    tag, ...Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])),
  }));
}

const hex = (token) => {
  assert.ok(tokens.has(token), `no token ${token}`);
  return tokens.get(token).value;
};
const fills = (source, role) => elements(source, role).map((e) => e.fill);

/** Corner points of path data, control points included. Arcs count by their end points. */
const points = (d) => [...d.replace(/A[\d.]+ [\d.]+ 0 [01] [01]/g, 'L').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)]
  .map(([, x, y]) => [Number(x), Number(y)]);

/** [offset, color] of every stop in the gradient a fill refers to. */
function stops(source, fill) {
  const id = fill.match(/^url\(#(.+)\)$/)?.[1];
  assert.ok(id, `${fill} is not a gradient`);
  const body = source.match(new RegExp(`id="${id}"[^>]*>(.*?)</(?:linear|radial)Gradient>`, 's'))[1];
  return [...body.matchAll(/offset="([^"]+)" stop-color="([^"]+)"/g)].map(([, offset, color]) => [Number(offset), color]);
}
const colorsOf = (source, fill) => stops(source, fill).map(([, color]) => color);

/** Token names a panel's color mark is painted with: its own solved ones, or the primary's. */
function markPaints(panel) {
  const own = json('source/geometry/paints.json').panels[panel];
  if (own) return own;
  assert.equal(panel, 'primary', `${panel} has no paints`);
  return {
    'mark-blue': 'mark-blue', 'mark-cyan': 'mark-cyan',
    'mark-spoke-blue': 'mark-spoke-blue', 'mark-spoke-cyan': 'mark-spoke-cyan',
    core: [
      [0, 'mark-core'], [0.3, 'mark-core-30'], [0.4, 'mark-core-40'], [0.5, 'mark-core-50'],
      [0.6, 'mark-core-60'], [0.7, 'mark-core-70'], [0.8, 'mark-core-80'], [0.9, 'mark-core-ring'],
    ],
  };
}

test('the logo folder holds exactly the planned files', () => {
  const found = readdirSync(new URL('../assets/logos/svg/', import.meta.url)).sort();
  assert.deepEqual(found, FILES.map((name) => `${name}.svg`).sort());
});

for (const name of FILES) {
  test(`${name}: self-contained, titled and painted in tokens only`, () => {
    const source = svg(name);
    assert.match(source, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 [\d.]+ [\d.]+" role="img">/);
    assert.match(source, /<title>WRLD\.AI<\/title>/);
    assert.doesNotMatch(source, /<(image|script|style|foreignObject|text)\b|href=|NaN|undefined|Infinity/);
    const hexes = new Set([...tokens.values()].map((t) => t.value).filter((v) => typeof v === 'string'));
    const paints = [...source.matchAll(/(?:fill|stop-color|flood-color)="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(paints.length > 0);
    for (const paint of paints) {
      if (paint === 'none' || paint.startsWith('url(#')) continue;
      assert.ok(hexes.has(paint), `${paint} is not a token value`);
    }
    const long = source.replace(/stop-opacity="[^"]*"/g, '').match(/\d+\.\d{3,}/);
    assert.equal(long, null, `${long} has over 2 decimals`);
  });

  test(`${name}: ids are its own and every reference resolves`, () => {
    const source = svg(name);
    const ids = [...source.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.ok(id.startsWith(`${name}--`), id);
    const used = new Set([...source.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]));
    assert.deepEqual([...used].sort(), [...ids].sort());
  });
}

test('only the app icon needs a filter', () => {
  // The glows of the primary mark are radial gradients.
  assert.deepEqual(FILES.filter((name) => svg(name).includes('<filter')), ['app-icon']);
});

test('one-color files use one color', () => {
  const paints = { white: 'white', black: 'mark-black', darkgrey: 'mono-darkgrey', lightgrey: 'mono-lightgrey' };
  for (const name of FILES) {
    const token = paints[name.split('-').at(-1)];
    if (!token) continue;
    const used = new Set([...svg(name).matchAll(/fill="(#[^"]+)"/g)].map((m) => m[1]));
    assert.deepEqual([...used], [tokens.get(token).value], name);
  }
});

const catalysts = FILES.filter((name) => /^(catalyst|lockup|app)/.test(name));
const placements = json('source/geometry/placements.json');

for (const name of catalysts) {
  test(`${name}: 16 nodes on 16 spokes around one core`, () => {
    const nodes = elements(svg(name), 'node');
    const spokes = elements(svg(name), 'spoke');
    const cores = elements(svg(name), 'core');
    assert.deepEqual([nodes.length, spokes.length, cores.length], [16, 16, 1]);
    const [core] = cores;
    nodes.forEach((node, i) => {
      // A spoke is a four-cornered bar: two corners at its start, two at the centre of its node.
      const [a, b, c, d, ...rest] = points(spokes[i].d);
      assert.equal(rest.length, 0);
      const middle = ([p, q]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const end = middle([b, c]);
      assert.ok(Math.hypot(end[0] - node.cx, end[1] - node.cy) < 0.02, `spoke ${i} ends on its node`);
      const start = middle([a, d]);
      assert.ok(Math.hypot(start[0] - core.cx, start[1] - core.cy) > Number(core.r), `spoke ${i} leaves the core's gap open`);
    });
  });
}

for (const name of catalysts.filter((n) => /color|gradient|app-icon/.test(n))) {
  test(`${name}: nodes, spokes and core wear their panel's paints`, () => {
    const source = svg(name);
    const { nodes } = json('source/geometry/catalyst-node.primary.json');
    const paints = markPaints(placements[name].panel);
    assert.deepEqual(fills(source, 'node'), nodes.map((n) => hex(paints[n.color])));
    assert.deepEqual(fills(source, 'spoke'), nodes.map((n) => hex(paints[n.color.replace('mark-', 'mark-spoke-')])));
    const [core] = elements(source, 'core');
    assert.deepEqual(stops(source, core.fill), paints.core.map(([offset, token]) => [offset, hex(token)]));
  });
}

test('letters wear the paints of their panel', () => {
  const horizontal = svg('lockup-horizontal-color');
  assert.deepEqual(
    fills(horizontal, 'letter'),
    ['wrld', 'wrld', 'wrld', 'wrld', 'a', 'i'].map((letters) => hex(`wordmark-h-${letters}`)),
  );
  const { panels } = json('source/geometry/wordmark.json');
  for (const [name, panel, token] of [
    ['lockup-vertical-color', 'lockup-v', 'wordmark-v'],
    ['lockup-vertical-gradient', 'lockup-h-gradient', 'wordmark-gradient'],
    ['wordmark-gradient', 'lockup-h-gradient', 'wordmark-gradient'],
  ]) {
    const [fill, ...others] = new Set(fills(svg(name), 'letter'));
    assert.equal(others.length, 0, `${name}: one gradient runs through all letters`);
    const expected = panels[panel].stops.map(([offset], i) => [Number(offset.toFixed(2)), hex(`${token}-${i + 1}`)]);
    assert.deepEqual(stops(svg(name), fill), expected, name);
  }
});

test('the primary mark glows in its measured paints', () => {
  const source = svg('catalyst-node-color');
  const glows = elements(source, 'glow').map((g) => new Set(colorsOf(source, g.fill)));
  assert.equal(glows.length, 18);
  const near = ['mark-glow', 'mark-glow-2', 'mark-glow-3', 'mark-glow-4', 'mark-glow-5', 'mark-glow-6'];
  assert.deepEqual([...glows[0]], [hex('mark-glow-wide')]);
  for (const glow of glows.slice(1, 17)) assert.deepEqual([...glow], [hex('mark-glow-node')]);
  assert.deepEqual([...glows[17]], near.map(hex));
});

for (const [name, panel] of [
  ['radial-burst-white', 'favicon'], ['favicon', 'favicon'],
  ['radial-burst-color', 'avatar'], ['social-avatar', 'avatar'],
]) {
  test(`${name}: spokes and alternating terminals as traced`, () => {
    const source = svg(name);
    const g = json(`source/geometry/radial-burst.${panel}.json`);
    const spokes = elements(source, 'spoke');
    const nodes = elements(source, 'node');
    const [ring] = elements(source, 'ring');
    assert.equal(spokes.length, 16);
    assert.deepEqual(nodes.map((n) => n.tag), g.nodes.map((n) => (n.shape === 'square' ? 'rect' : 'circle')));
    nodes.forEach((n, i) => assert.equal(n.tag, i % 2 ? 'circle' : 'rect', `terminal ${i}`));
    if (panel === 'favicon') return; // one color, checked above
    const cycle = ['blue', 'cyan', 'blue', 'violet'];
    spokes.forEach((s, i) => assert.deepEqual(
      colorsOf(source, s.fill),
      ['inner', 'outer'].map((end) => hex(`burst-spoke-${cycle[i % 4]}-${end}`)), `spoke ${i}`,
    ));
    const terminals = ['lime', 'cyan', 'lime', 'violet'];
    nodes.forEach((n, i) => assert.equal(n.fill, hex(`burst-${terminals[i % 4]}`), `terminal ${i}`));
    assert.deepEqual(colorsOf(source, ring.fill), [hex('burst-ring-start'), hex('burst-ring-end')]);
  });
}

test('tiles and the avatar disc wear their own paints', () => {
  assert.deepEqual(fills(svg('favicon'), 'tile'), [hex('favicon-tile')]);
  assert.deepEqual(fills(svg('favicon'), 'border'), [hex('favicon-tile-border')]);
  const icon = svg('app-icon');
  assert.deepEqual(colorsOf(icon, fills(icon, 'tile')[0]), [1, 2, 3, 4, 5].map((i) => hex(`mark-tile-${i}`)));
  assert.deepEqual(colorsOf(icon, fills(icon, 'border')[0]), [hex('mark-tile-border-start'), hex('mark-tile-border-end')]);
  assert.deepEqual(fills(icon, 'glow'), [hex('mark-tile-glow')]);
  const tile = svg('app-icon-tile');
  assert.deepEqual(colorsOf(tile, fills(tile, 'tile')[0]), [1, 2, 3, 4, 5].map((i) => hex(`mark-tile-${i}`)));
  assert.deepEqual(colorsOf(tile, fills(tile, 'border')[0]), [hex('mark-tile-border-start'), hex('mark-tile-border-end')]);
  const avatar = svg('social-avatar');
  assert.deepEqual(colorsOf(avatar, fills(avatar, 'disc')[0]), [hex('mark-disc-start'), hex('mark-disc-end')]);
  assert.deepEqual([...new Set(colorsOf(avatar, fills(avatar, 'glow')[0]))], [hex('mark-disc-haze')]);
});

/** Box of one drawn element, a blurred one with the reach of its glow. */
function bounds(e, blur) {
  const n = (key) => Number(e[key]);
  if (e.tag === 'circle') return [n('cx') - n('r'), n('cy') - n('r'), n('cx') + n('r'), n('cy') + n('r')];
  if (e.tag === 'path') {
    const [xs, ys] = [0, 1].map((axis) => points(e.d).map((p) => p[axis]));
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const reach = e.filter ? 2.5 * blur : 0; // past 2.5 sigma a glow is below 1 percent
  // A square turned by 45 degrees reaches out by its diagonal, less its rounded corner.
  const grow = e.transform ? (Math.SQRT2 - 1) * (n('width') / 2 - n('rx')) : 0;
  return [n('x') - reach - grow, n('y') - reach - grow, n('x') + n('width') + reach + grow, n('y') + n('height') + reach + grow];
}

test('app-icon-tile is the app icon without its glow, cut square at the tile edge', () => {
  const [tile, icon] = [svg('app-icon-tile'), svg('app-icon')];
  assert.doesNotMatch(tile, /data-role="glow"|<filter/);
  const [, width, height] = tile.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
  assert.equal(width, height);
  const [border] = elements(tile, 'border');
  assert.equal(width, Number(border.width));
  assert.equal(Number(border.x), 0);
  assert.ok(Math.abs(Number(border.y) * 2 + Number(border.height) - height) < 0.02, 'tile is centred');
  // Same artwork: every shape of the icon, moved by one offset.
  const [from] = elements(icon, 'border');
  const [dx, dy] = [from.x - border.x, from.y - border.y];
  for (const role of ['border', 'tile', 'node', 'core', 'spoke']) {
    const [a, b] = [elements(tile, role), elements(icon, role)];
    assert.equal(a.length, b.length, role);
    a.forEach((shape, i) => {
      for (const key of ['r', 'rx', 'width', 'height']) assert.equal(shape[key], b[i][key], `${role} ${key}`);
      const moved = shape.d ? points(shape.d) : [[Number(shape.x ?? shape.cx), Number(shape.y ?? shape.cy)]];
      const was = b[i].d ? points(b[i].d) : [[Number(b[i].x ?? b[i].cx), Number(b[i].y ?? b[i].cy)]];
      moved.forEach(([x, y], k) => assert.ok(Math.abs(was[k][0] - x - dx) < 0.02 && Math.abs(was[k][1] - y - dy) < 0.02, `${role} ${i} moved`));
    });
  }
});

// The tile file is cut at the tile's edge; every other file keeps a margin.
for (const name of FILES.filter((n) => n !== 'app-icon-tile')) {
  test(`${name}: all artwork and glow lies inside the viewBox, with a margin`, () => {
    const source = svg(name);
    const [, width, height] = source.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
    const blur = Number(source.match(/stdDeviation="([\d.]+)"/)?.[1]);
    const roles = new Set([...source.matchAll(/data-role="(\w+)"/g)].map((m) => m[1]));
    const boxes = [...roles].flatMap((role) => elements(source, role)).map((e) => bounds(e, blur));
    const drawn = source.match(/<(?:circle|rect|path|line|polygon|ellipse)\b/g).length;
    assert.equal(boxes.length, drawn, 'every shape has a role');
    const edges = [0, 1].map((i) => Math.min(...boxes.map((b) => b[i])));
    edges.push(width - Math.max(...boxes.map((b) => b[2])), height - Math.max(...boxes.map((b) => b[3])));
    for (const edge of edges) {
      assert.ok(edge > 7.5, `only ${edge} clear at one side`);
      assert.ok(edge < (blur ? 30 : 8.5), `${edge} clear at one side is not tight`);
    }
  });
}

test('app-icon-tile: artwork fills the square without leaving it', () => {
  const source = svg('app-icon-tile');
  const [, side] = source.match(/viewBox="0 0 ([\d.]+) /).map(Number);
  const roles = new Set([...source.matchAll(/data-role="(\w+)"/g)].map((m) => m[1]));
  const boxes = [...roles].flatMap((role) => elements(source, role)).map((e) => bounds(e));
  assert.equal(boxes.length, source.match(/<(?:circle|rect|path|line|polygon|ellipse)\b/g).length);
  const edges = [0, 1].map((i) => Math.min(...boxes.map((b) => b[i])));
  edges.push(side - Math.max(...boxes.map((b) => b[2])), side - Math.max(...boxes.map((b) => b[3])));
  for (const edge of edges) assert.ok(edge >= -0.02 && edge < 1.5, `${edge} at one side`);
});

test('shapes are filled, never stroked', () => {
  // Live strokes change weight when a logo is scaled in Illustrator or Figma.
  for (const name of FILES) assert.doesNotMatch(svg(name), /stroke/, name);
});

test('a missing glow sample is named', async () => {
  const { glowStops } = await import('../scripts/render_marks.mjs');
  assert.throws(() => glowStops('mark-glow', [[4.2, 'mark-glow']], 10), /mark-glow.*4\.2/);
});

test('wordmarks carry six letters and never a font', () => {
  for (const name of FILES.filter((n) => /^(wordmark|lockup)/.test(n))) {
    assert.equal(elements(svg(name), 'letter').length, 6, name);
    assert.doesNotMatch(svg(name), /font-/);
  }
});

test('artwork tokens are the sampled board colors', () => {
  const { colors, panels: sampled } = json('source/geometry/colors.json');
  const { panels } = json('source/geometry/wordmark.json');
  const tiles = json('source/geometry/tiles.json');
  // mark-core-flat is a plain median; the flat cores are drawn from paints.json instead.
  const { white, black, darkgrey, lightgrey, 'mark-core-flat': _, ...marks } = colors;
  assert.ok(white && black, 'sampled, but drawn as pure white and black');
  const expected = {
    ...marks,
    ...json('source/geometry/paints.json').colors,
    'mark-black': black, 'mono-darkgrey': darkgrey, 'mono-lightgrey': lightgrey,
    ...json('source/geometry/radial-burst.avatar.json').colors,
    ...tiles['app-icon'].colors, ...tiles.favicon.colors,
    'wordmark-h-wrld': panels['lockup-h'].flat.WRLD,
    'wordmark-h-a': panels['lockup-h'].flat.A,
    'wordmark-h-i': panels['lockup-h'].flat.I,
  };
  // Core shading at a share of the radius, and glow paints from the edge outwards.
  const core = new Map(sampled.primary.coreProfile);
  for (const f of [0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) expected[`mark-core-${f * 100}`] = core.get(f);
  sampled.primary['mark-glow'].falloff.filter(([d]) => [3, 6.01, 9.01, 12.02, 18.02, 24.03].includes(d))
    .forEach(([, , hex], i) => { expected[i ? `mark-glow-${i + 1}` : 'mark-glow'] = hex; });
  expected['mark-glow-node'] = sampled.primary['mark-glow-node'].paint;
  expected['mark-glow-wide'] = sampled.primary['mark-glow-wide'].falloff[2][2]; // where it is strongest
  panels['lockup-v'].stops.forEach(([, hex], i) => { expected[`wordmark-v-${i + 1}`] = hex; });
  panels['lockup-h-gradient'].stops.forEach(([, hex], i) => { expected[`wordmark-gradient-${i + 1}`] = hex; });
  for (const [name, hex] of Object.entries(expected)) {
    assert.equal(tokens.get(name)?.value, hex, name);
    assert.match(tokens.get(name).usage, /Artwork only/, name);
  }
});

test('svg files are in sync with the renderer', async () => {
  const { renderAll } = await import('../scripts/render_marks.mjs');
  for (const { name, source } of renderAll()) assert.equal(source, svg(name), `${name}: run npm run marks`);
});

test('rendering modes are exact', async () => {
  const { renderMark, renderWordmark } = await import('../scripts/render_marks.mjs');
  const g = json('source/geometry/catalyst-node.primary.json');
  assert.match(renderMark(g, { mode: 'color', glow: true }), /data-role="glow"/);
  assert.doesNotMatch(renderMark(g, { mode: 'color', glow: false }), /data-role="glow"/);
  assert.doesNotMatch(renderMark(g, { mode: 'white', glow: false }), /Gradient/);
  assert.throws(() => renderMark(g, { mode: 'pink', glow: false }), /pink/);
  assert.throws(() => renderWordmark('pink'), /pink/);
});
