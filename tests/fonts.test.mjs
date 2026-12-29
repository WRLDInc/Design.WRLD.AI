import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
const path = (rel) => fileURLToPath(new URL(rel, root));
const read = (rel) => readFileSync(path(rel), 'utf8');
const { type } = JSON.parse(read('tokens/tokens.json'));

// Comments stripped so commented-out rules never count.
const css = () => read('colors_and_type.css').replace(/\/\*[\s\S]*?\*\//g, '');
const fontFaces = () =>
  [...css().matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => ({
    family: body.match(/font-family:\s*["']([^"']+)["']/)[1],
    file: body.match(/url\(["']?(?:\.\/)?([^"')]+)["']?\)/)[1],
    weight: body.match(/font-weight:\s*(\d+)/)[1],
  }));

/** Declarations of the rule whose selector is exactly `selector`. */
function rule(selector) {
  for (const [, selectors, body] of css().matchAll(/([^{}@;]+)\{([^{}]*)\}/g)) {
    if (selectors.trim() !== selector) continue;
    return Object.fromEntries(
      body.split(';').filter((d) => d.includes(':')).map((d) => {
        const [property, ...value] = d.split(':');
        return [property.trim(), value.join(':').trim()];
      }),
    );
  }
  assert.fail(`no rule for "${selector}"`);
}

test('every type.fonts[].file exists', () => {
  assert.ok(type.fonts.length > 0, 'type.fonts is empty');
  for (const { file } of type.fonts) {
    assert.ok(existsSync(path(file)) && statSync(path(file)).size > 0, `missing ${file}`);
  }
});

test('every @font-face url in colors_and_type.css resolves to a file', () => {
  const faces = fontFaces();
  assert.ok(faces.length > 0, 'no @font-face rules');
  for (const { file } of faces) assert.ok(existsSync(path(file)), `missing ${file}`);
});

test('@font-face rules match type.fonts', () => {
  const key = ({ family, file, weight }) => `${family} ${weight} ${file}`;
  assert.deepEqual(fontFaces().map(key).sort(), type.fonts.map(key).sort());
});

test('type.families has display, body, mono', () => {
  const faces = new Set(type.fonts.map((font) => font.family));
  for (const key of ['display', 'body', 'mono']) {
    const first = type.families[key]?.match(/^"([^"]+)"/)?.[1];
    assert.ok(faces.has(first), `families.${key} does not start with a shipped face`);
  }
});

test('type groups are Display, Text and Mono with fixed sizes', () => {
  assert.deepEqual(type.groups.map((g) => g.name), ['Display', 'Text', 'Mono']);
  for (const { family, styles } of type.groups) {
    assert.ok(type.families[family], `unknown family ${family}`);
    assert.ok(styles.length > 0);
    for (const { name, fontSize } of styles) assert.match(fontSize, /^[\d.]+(px|rem)$/, name);
  }
});

test('stand-in fonts are labeled provisional with the real names', () => {
  const usage = (name) => type.groups.find((g) => g.name === name).styles.map((s) => s.usage);
  for (const text of usage('Display')) assert.match(text, /provisional.*WRLD Gothic Bold/i);
  for (const text of usage('Mono')) assert.match(text, /provisional.*WRLD Mono/i);
  for (const text of usage('Text')) assert.match(text, /provisional/i);
  assert.match(read('colors_and_type.css'), /provisional[\s\S]*WRLD Gothic Bold[\s\S]*WRLD Mono/i);
});

test('element styles follow the type scale', () => {
  const elements = {
    h1: 'heading-1', h2: 'heading-2', h3: 'heading-3', h4: 'heading-4', h5: 'heading-5',
    h6: 'heading-6', p: 'body', code: 'code', '.eyebrow': 'eyebrow',
  };
  for (const [selector, name] of Object.entries(elements)) {
    const group = type.groups.find((g) => g.styles.some((s) => s.name === name));
    assert.ok(group, `no type style "${name}"`);
    const style = group.styles.find((s) => s.name === name);
    const declared = rule(selector);
    assert.equal(declared['font-size'], style.fontSize, `${selector} font-size`);
    assert.equal(declared['line-height'], style.lineHeight, `${selector} line-height`);
    assert.equal(declared['font-weight'], style.fontWeight, `${selector} font-weight`);
  }
});

test('tokens.css is imported and links use accent-ink', () => {
  assert.match(css(), /^\s*@import "\.\/tokens\/tokens\.css";/);
  assert.equal(rule('a').color, 'var(--accent-ink)');
});

test('reduced motion collapses every duration token', () => {
  const block = css().match(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*:root\s*\{([^}]*)\}/)?.[1];
  assert.ok(block, 'no reduced-motion override');
  const { motion } = JSON.parse(read('tokens/tokens.json'));
  for (const { name } of motion.tokens.filter((t) => t.name.startsWith('duration-'))) {
    assert.match(block, new RegExp(`--${name}: 1ms;`), name);
  }
});

const HEADINGS = 'h1, h2, h3, h4, h5, h6';

test('headings are all caps', () => {
  assert.equal(rule(HEADINGS)['text-transform'], 'uppercase');
});

test('code inside headings and small scales with its parent', () => {
  const nested = rule(`:is(${HEADINGS}, small) code`);
  assert.equal(nested['font-size'], '0.9em');
  assert.equal(nested['font-weight'], 'inherit');
  assert.equal(nested['line-height'], 'inherit');
});

test('strong in headings inherits weight and th is medium', () => {
  assert.equal(rule(`:is(${HEADINGS}) :is(b, strong)`)['font-weight'], 'inherit');
  assert.equal(rule('th')['font-weight'], '500');
});

test('each theme sets its color-scheme', () => {
  assert.equal(rule(':root,\n[data-theme="dark"]')['color-scheme'], 'dark');
  assert.equal(rule('[data-theme="light"]')['color-scheme'], 'light');
});

test('the page has no margin of its own', () => {
  assert.equal(rule('body').margin, '0');
});

test('small follows the body-small style', () => {
  const style = type.groups.flatMap((g) => g.styles).find((s) => s.name === 'body-small');
  assert.equal(rule('small')['font-size'], style.fontSize);
  assert.equal(rule('small')['line-height'], style.lineHeight);
});
