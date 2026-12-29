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
  const sequence = (g) => g.nodes.map((n) => n.color);
  const expected = sequence(geometry('primary'));
  assert.equal(expected.filter((c) => c === 'mark-blue').length, 8);
  for (const [id] of colorPanels) assert.deepEqual(sequence(geometry(id)), expected, id);
  assert.deepEqual(sequence(geometry('master')), expected, 'master');
});

test('only the primary core is a ring', () => {
  for (const [id] of panels) {
    const { r, ringWidth } = geometry(id).core;
    if (id === 'primary') assert.ok(ringWidth > 0 && ringWidth < r, id);
    else assert.equal(ringWidth, 0, id);
  }
});

test('master is drawable and names the large panels it averages', () => {
  const master = geometry('master');
  assert.equal(master.nodes.length, 16);
  assertDrawable(master, 'master');
  assert.deepEqual(master.sources, panels.filter(([, p]) => p.large).map(([id]) => id));
});

test('comparison covers every panel and applies the 1.0 board px rule', () => {
  const comparison = json('source/geometry/comparison.json');
  assert.equal(comparison.thresholdPx, 1);
  assert.deepEqual(Object.keys(comparison.panels).sort(), panels.map(([id]) => id).sort());
  const master = geometry('master');
  for (const [id, entry] of Object.entries(comparison.panels)) {
    // Recomputed from the committed geometry, so the two files cannot drift apart.
    const g = geometry(id);
    const { boardOrigin, boardScale } = entry.masterPlacement;
    const deviation = Math.max(...g.nodes.map((n, i) => Math.hypot(
      g.boardOrigin.x + n.x / g.boardScale - boardOrigin.x - master.nodes[i].x / boardScale,
      g.boardOrigin.y + n.y / g.boardScale - boardOrigin.y - master.nodes[i].y / boardScale,
    )));
    near(entry.maxNodeDeviationPx, deviation, 0.005, `${id}: maxNodeDeviationPx`);
    assert.equal(entry.geometry, entry.maxNodeDeviationPx <= 1 ? 'master' : 'own', id);
  }
});

test('sampled artwork colors are recorded for every class and panel', () => {
  const colors = json('source/geometry/colors.json');
  for (const name of [
    'mark-blue', 'mark-cyan', 'mark-core', 'mark-core-ring', 'white', 'black', 'darkgrey', 'lightgrey',
  ]) {
    assert.match(colors.colors[name] ?? '', HEX, name);
  }
  for (const [id, panel] of panels) {
    for (const name of [...panel.expectedColors, 'core']) {
      assert.match(colors.panels[id]?.[name] ?? '', HEX, `${id}: ${name}`);
    }
  }
});
