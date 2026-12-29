import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Reads only committed JSON: neither Python nor the brand board is needed.
const json = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const geometry = (name) => json(`source/geometry/catalyst-node.${name}.json`);
const panels = Object.entries(json('scripts/trace/panels.json')).filter(
  ([, panel]) => panel.mark === 'catalyst-node',
);
const colorPanels = panels.filter(([, panel]) => panel.mode === 'color');

const MARGIN = 8; // clear space between the mark's bounding circle and the 512 box
const MAX_LEAN = 12; // degrees between a spoke start and its node, seen from the core
const HEX = /^#[0-9A-F]{6}$/;
const near = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual}, expected ${expected}`);

/** Everything a drawable Catalyst Node must satisfy, whichever panel it came from. */
function assertDrawable(g, id) {
  assert.equal(g.viewBox, 512, id);
  for (const { x, y, r } of [{ ...g.center, r: g.core.r }, ...g.nodes]) {
    assert.ok(r > 0, `${id}: radius ${r}`);
    for (const edge of [x - r, x + r, y - r, y + r]) {
      assert.ok(edge >= 0 && edge <= 512, `${id}: edge ${edge} outside the box`);
    }
  }
  assert.ok(g.spokeWidth > 0 && g.spokeWidth < g.core.r, `${id}: spokeWidth ${g.spokeWidth}`);
  assert.ok(g.coreGap > g.core.r, `${id}: spokes must start clear of the core`);

  const reach = g.nodes.map((n) => Math.hypot(n.x - g.center.x, n.y - g.center.y));
  g.nodes.forEach((n, i) => assert.ok(reach[i] - n.r > g.coreGap, `${id}: node ${i} has no spoke`));
  g.nodes.forEach((n, i) => {
    // Spokes start on the core gap and aim at their node; the largest real lean is about 10 degrees.
    assert.ok(Number.isFinite(n.x1) && Number.isFinite(n.y1), `${id}: node ${i} spoke start missing`);
    const [dx, dy] = [n.x1 - g.center.x, n.y1 - g.center.y];
    near(Math.hypot(dx, dy), g.coreGap, 1, `${id}: node ${i} spoke start radius`);
    const cosine = (dx * (n.x - g.center.x) + dy * (n.y - g.center.y)) / (Math.hypot(dx, dy) * reach[i]);
    assert.ok(cosine > Math.cos((MAX_LEAN * Math.PI) / 180), `${id}: spoke ${i} misses its node`);
  });
  const outer = Math.max(...g.nodes.map((n, i) => reach[i] + n.r));
  near(outer, 256 - MARGIN, 0.01, `${id}: bounding radius`);
}

test('all ten Catalyst Node panels are listed', () => {
  assert.deepEqual(panels.map(([id]) => id).sort(), [
    'app-icon', 'lockup-h', 'lockup-h-gradient', 'lockup-v', 'mono-darkgrey',
    'mono-lightgrey', 'onecolor-black-h', 'onecolor-white-h', 'onecolor-white-v', 'primary',
  ]);
});

for (const [id, panel] of panels) {
  test(`${id}: traced geometry matches the board count and is drawable`, () => {
    const g = geometry(id);
    assert.equal(panel.expectedNodes, 16);
    assert.equal(g.nodes.length, panel.expectedNodes);
    assertDrawable(g, id);
    assert.deepEqual([...new Set(g.nodes.map((n) => n.color))].sort(), [...panel.expectedColors].sort());
  });

  test(`${id}: geometry maps back inside its own board crop`, () => {
    const g = geometry(id);
    const [x0, y0, x1, y1] = panel.crop;
    for (const { x, y, r } of g.nodes) {
      const bx = g.boardOrigin.x + x / g.boardScale;
      const by = g.boardOrigin.y + y / g.boardScale;
      const br = r / g.boardScale;
      assert.ok(bx - br > x0 && bx + br < x1 && by - br > y0 && by + br < y1, `${id}: ${bx},${by}`);
      for (const [a, b, c, d] of [...panel.exclude, ...(panel.wordmark ? [panel.wordmark] : [])]) {
        assert.ok(bx < a || bx > c || by < b || by > d, `${id}: node inside a masked region`);
      }
    }
  });
}

test('every color panel colors the same nodes blue and cyan', () => {
  // lockup-h copies its colors from primary (nodeColorsFrom), so checking it would prove nothing.
  const sampled = colorPanels.filter(([, panel]) => !panel.nodeColorsFrom);
  assert.equal(sampled.length, 4);
  const sequence = (g) => g.nodes.map((n) => n.color);
  const expected = sequence(geometry('primary'));
  assert.equal(expected.filter((c) => c === 'mark-blue').length, 8);
  for (const [id] of sampled) assert.deepEqual(sequence(geometry(id)), expected, id);
  assert.deepEqual(sequence(geometry('master')), expected, 'master');
});

test('only the primary core has a rim, and it is thin', () => {
  for (const [id] of panels) {
    const { ringWidth, ringColor } = geometry(id).core;
    if (id === 'primary') {
      // About 2.2 board px of 9.6: the bright violet rim, not the shading inside it.
      near(ringWidth, 6.75, 1, 'primary ringWidth');
      assert.equal(ringColor, 'mark-core-ring');
    } else {
      assert.equal(ringWidth, 0, id);
      assert.equal(ringColor, undefined, id);
    }
  }
});

test('every color name used by a geometry is a sampled color', () => {
  const { colors } = json('source/geometry/colors.json');
  for (const id of [...panels.map(([name]) => name), 'master']) {
    const { core, nodes } = geometry(id);
    const used = [core.color, ...(core.ringColor ? [core.ringColor] : []), ...nodes.map((n) => n.color)];
    for (const name of used) assert.match(colors[name] ?? '', HEX, `${id}: ${name}`);
  }
});

test('master is drawable and names the large panels it averages', () => {
  const master = geometry('master');
  assert.equal(master.nodes.length, 16);
  assertDrawable(master, 'master');
  assert.deepEqual(master.sources, panels.filter(([, p]) => p.large).map(([id]) => id));
});

test('panels.json decides which panels draw from the master', () => {
  const own = panels.filter(([, panel]) => panel.geometry === 'own').map(([id]) => id);
  assert.deepEqual(own.sort(), [
    'app-icon', 'lockup-h-gradient', 'lockup-v', 'onecolor-white-v', 'primary',
  ]);
  for (const [id, panel] of panels) assert.ok(['own', 'master'].includes(panel.geometry), id);
});

test('comparison covers every panel and agrees with the geometry files', () => {
  const comparison = json('source/geometry/comparison.json');
  assert.deepEqual(Object.keys(comparison.panels).sort(), panels.map(([id]) => id).sort());
  const master = geometry('master');
  for (const [id, panel] of panels) {
    const entry = comparison.panels[id];
    assert.equal(entry.geometry, panel.geometry, id);
    // Recomputed from the committed geometry, so the two files cannot drift apart.
    const g = geometry(id);
    const { boardOrigin, boardScale } = entry.masterPlacement;
    const deviations = g.nodes.map((n, i) => Math.hypot(
      g.boardOrigin.x + n.x / g.boardScale - boardOrigin.x - master.nodes[i].x / boardScale,
      g.boardOrigin.y + n.y / g.boardScale - boardOrigin.y - master.nodes[i].y / boardScale,
    ));
    const rms = Math.sqrt(deviations.reduce((sum, d) => sum + d * d, 0) / deviations.length);
    near(entry.maxNodeDeviationPx, Math.max(...deviations), 0.005, `${id}: maxNodeDeviationPx`);
    near(entry.rmsNodeDeviationPx, rms, 0.005, `${id}: rmsNodeDeviationPx`);
    near(entry.spokeWidth, (g.spokeWidth / g.boardScale) * boardScale, 0.005, `${id}: spokeWidth`);
    near(entry.coreRadius, (g.core.r / g.boardScale) * boardScale, 0.005, `${id}: coreRadius`);
  }
});

test('sampled artwork colors are recorded for every class and panel', () => {
  const colors = json('source/geometry/colors.json');
  for (const name of [
    'mark-blue', 'mark-cyan', 'mark-core', 'mark-core-ring', 'mark-core-flat',
    'mark-spoke-blue', 'mark-spoke-cyan', 'white', 'black', 'darkgrey', 'lightgrey',
  ]) {
    assert.match(colors.colors[name] ?? '', HEX, name);
  }
  for (const [id, panel] of panels) {
    for (const name of [...panel.expectedColors, 'core']) {
      assert.match(colors.panels[id]?.[name] ?? '', HEX, `${id}: ${name}`);
    }
  }
});

test('primary records the glows around the core, around the nodes and across the mark', () => {
  const { primary, ...others } = json('source/geometry/colors.json').panels;
  for (const name of ['mark-glow', 'mark-glow-node', 'mark-glow-wide']) {
    const glow = primary[name];
    assert.ok(glow, name);
    assert.match(glow.color, HEX, `${name}: color`);
    assert.match(glow.paint, HEX, `${name}: paint`);
    assert.ok(glow.opacity > 0 && glow.opacity < 1, `${name}: opacity`);
    assert.ok(glow.halfRadius > 0 && glow.halfRadius < 100, `${name}: halfRadius ${glow.halfRadius}`);
    assert.match(glow.ground, HEX, `${name}: ground`);
    // [distance from the edge in 512-units, opacity, paint], strongest first, fading to nothing.
    assert.ok(glow.falloff.length >= 5, `${name}: falloff`);
    assert.equal(glow.falloff[0][1], glow.opacity, `${name}: falloff starts at full strength`);
    assert.ok(glow.falloff.at(-1)[1] <= 0.02, `${name}: would end in a visible edge`);
    glow.falloff.slice(1).forEach(([distance, opacity, paint], i) => {
      assert.match(paint, HEX, `${name}: paint at ${distance}`);
      assert.ok(distance > glow.falloff[i][0], `${name}: distances ascend`);
      assert.ok(opacity <= glow.falloff[i][1] + 0.01, `${name}: fades at ${distance}`);
    });
    for (const [id, colors] of Object.entries(others)) assert.equal(colors[name], undefined, id);
  }
  assert.ok(primary['mark-glow'].opacity > primary['mark-glow-node'].opacity, 'the core glows stronger');
});
