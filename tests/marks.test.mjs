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
  'radial-burst-white', 'radial-burst-color', 'app-icon', 'social-avatar', 'favicon',
];

/** Attributes of every element with this data-role, in document order. */
function elements(source, role) {
  return [...source.matchAll(new RegExp(`<(\\w+) data-role="${role}"([^>]*)>`, 'g'))].map(([, tag, rest]) => ({
    tag, ...Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])),
  }));
}

test('the logo folder holds exactly the planned files', () => {
  const found = readdirSync(new URL('../assets/logos/svg/', import.meta.url)).sort();
  assert.deepEqual(found, FILES.map((name) => `${name}.svg`).sort());
});

for (const name of FILES) {
  test(`${name}: self-contained, titled and painted in tokens only`, () => {
    const source = svg(name);
    assert.match(source, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 [\d.]+ [\d.]+" role="img">/);
    assert.match(source, /<title>WRLD AI<\/title>/);
    assert.doesNotMatch(source, /<(image|script|style|foreignObject|text)\b|href=|NaN|undefined|Infinity/);
    const hexes = new Set([...tokens.values()].map((t) => t.value).filter((v) => typeof v === 'string'));
    const paints = [...source.matchAll(/(?:fill|stroke|stop-color|flood-color)="([^"]+)"/g)].map((m) => m[1]);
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
    const used = new Set([...svg(name).matchAll(/(?:fill|stroke)="(#[^"]+)"/g)].map((m) => m[1]));
    assert.deepEqual([...used], [tokens.get(token).value], name);
  }
});

const catalysts = FILES.filter((name) => /^(catalyst|lockup|app)/.test(name));
for (const name of catalysts) {
  test(`${name}: 16 nodes on 16 spokes around one core`, () => {
    const nodes = elements(svg(name), 'node');
    const spokes = elements(svg(name), 'spoke');
    const cores = elements(svg(name), 'core');
    assert.deepEqual([nodes.length, spokes.length, cores.length], [16, 16, 1]);
    const [core] = cores;
    nodes.forEach((node, i) => {
      assert.deepEqual([spokes[i].x2, spokes[i].y2], [node.cx, node.cy], `spoke ${i} ends on its node`);
      const start = Math.hypot(spokes[i].x1 - core.cx, spokes[i].y1 - core.cy);
      assert.ok(start > Number(core.r), `spoke ${i} leaves the gap around the core open`);
    });
  });
}

test('color marks paint the nodes in the traced sequence', () => {
  const { nodes } = json('source/geometry/catalyst-node.primary.json');
  const expected = nodes.map((n) => tokens.get(n.color).value);
  for (const name of catalysts.filter((n) => /color|gradient|app-icon/.test(n))) {
    assert.deepEqual(elements(svg(name), 'node').map((n) => n.fill), expected, name);
  }
});

for (const [name, panel] of [
  ['radial-burst-white', 'favicon'], ['favicon', 'favicon'],
  ['radial-burst-color', 'avatar'], ['social-avatar', 'avatar'],
]) {
  test(`${name}: spokes and alternating terminals as traced`, () => {
    const g = json(`source/geometry/radial-burst.${panel}.json`);
    const spokes = elements(svg(name), 'spoke');
    const nodes = elements(svg(name), 'node');
    assert.equal(spokes.length, 16);
    assert.equal(elements(svg(name), 'ring').length, 1);
    assert.deepEqual(nodes.map((n) => n.tag), g.nodes.map((n) => (n.shape === 'square' ? 'rect' : 'circle')));
    nodes.forEach((n, i) => assert.equal(n.tag, i % 2 ? 'circle' : 'rect', `terminal ${i}`));
    if (panel === 'avatar') {
      const cycle = ['blue', 'cyan', 'blue', 'violet'];
      spokes.forEach((s, i) => assert.equal(s.stroke, `url(#${name}--spoke-${cycle[i % 4]})`, `spoke ${i}`));
      const terminals = ['lime', 'cyan', 'lime', 'violet'];
      nodes.forEach((n, i) => assert.equal(n.fill, tokens.get(`burst-${terminals[i % 4]}`).value, `terminal ${i}`));
    }
  });
}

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
  const { white, black, darkgrey, lightgrey, ...marks } = colors;
  assert.ok(white && black, 'sampled, but drawn as pure white and black');
  const expected = {
    ...marks,
    'mark-black': black, 'mono-darkgrey': darkgrey, 'mono-lightgrey': lightgrey,
    ...json('source/geometry/radial-burst.avatar.json').colors,
    ...tiles['app-icon'].colors, ...tiles.favicon.colors,
    'wordmark-h-wrld': panels['lockup-h'].flat.WRLD,
    'wordmark-h-a': panels['lockup-h'].flat.A,
    'wordmark-h-i': panels['lockup-h'].flat.I,
  };
  // Core shading at a share of the radius, and glow paints from the edge outwards.
  const core = new Map(sampled.primary.coreProfile);
  const flat = new Map(sampled['lockup-h-gradient'].coreProfile);
  for (const f of [0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) expected[`mark-core-${f * 100}`] = core.get(f);
  for (const f of [0, 0.3, 0.4, 0.6, 0.7, 0.8]) expected[`mark-core-flat-${f * 100}`] = flat.get(f);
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
