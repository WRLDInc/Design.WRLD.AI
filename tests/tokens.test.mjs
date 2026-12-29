import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCss } from '../scripts/build_tokens.mjs';
import { contrast } from './_util.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const tokens = JSON.parse(read('tokens/tokens.json'));
const colors = new Map(tokens.color.tokens.map((t) => [t.name, t.value]));
const families = Object.entries(tokens).filter(([key, v]) => key !== 'type' && typeof v === 'object');

// The Claude design system page drops an entry whose name does not match.
const NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;

// A plain string is the first theme's value; a missing theme inherits it.
const themed = (value, theme) =>
  typeof value === 'string' ? value : (value[theme] ?? value[tokens.color.themes[0].id]);

function hex(name, theme) {
  assert.ok(colors.has(name), `no color token "${name}"`);
  const value = themed(colors.get(name), theme);
  const alias = value.match(/^\{(.+)\}$/);
  return alias ? hex(alias[1], theme) : value;
}

test('palette exact', () => {
  const palette = {
    'electric-blue': '#007FEE',
    cyan: '#00ADEE',
    'warm-amber': '#EE9300',
    ultraviolet: '#6C5CFF',
    'optimization-lime': '#9BE564',
    white: '#FFFFFF',
    'near-black': '#0F0F0F',
  };
  for (const [name, expected] of Object.entries(palette)) {
    assert.equal(hex(name, 'dark').toUpperCase(), expected, name);
  }
});

test('themes order', () => {
  assert.deepEqual(tokens.color.themes.map((t) => t.id), ['dark', 'light']);
});

test('list shape and names', () => {
  const seen = new Set();
  for (const [family, body] of families) {
    assert.ok(Array.isArray(body.tokens), `${family}.tokens is not a list`);
    for (const { name, usage } of body.tokens) {
      assert.match(name, NAME);
      assert.ok(!seen.has(name), `duplicate token name "${name}"`);
      seen.add(name);
      assert.ok(typeof usage === 'string' && usage.trim(), `${name} has no usage`);
    }
  }
});

test('type style names are usable and unique', () => {
  const names = tokens.type.groups.flatMap((group) => group.styles).map((style) => style.name);
  for (const name of names) assert.match(name, NAME);
  assert.equal(new Set(names).size, names.length);
});

test('no dropped type values', () => {
  for (const [key, stack] of Object.entries(tokens.type.families)) {
    assert.doesNotMatch(stack, /[()\\]/, key);
    assert.ok(stack.length < 200, `${key} is ${stack.length} characters`);
  }
  for (const font of tokens.type.fonts) {
    for (const key of ['family', 'file', 'weight']) {
      assert.ok(typeof font[key] === 'string' && font[key].trim(), `${JSON.stringify(font)}: ${key}`);
    }
  }
});

test('no dropped color values', () => {
  for (const { name, value } of tokens.color.tokens) {
    for (const v of typeof value === 'string' ? [value] : Object.values(value)) {
      const alias = v.match(/^\{(.+)\}$/);
      if (alias) {
        assert.ok(colors.has(alias[1]) && alias[1] !== name, `${name}: bad alias ${v}`);
      } else {
        // Hex only, so no named colors, var() or color-mix().
        assert.match(v, /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i, name);
      }
    }
  }
  for (const [family, body] of families) {
    for (const { name, value } of body.tokens) {
      assert.doesNotMatch(JSON.stringify(value), /var\(|color-mix\(/, `${family} ${name}`);
    }
  }
});

test('text contrast', () => {
  const atLeast = (fg, bg, theme, min) => {
    const ratio = contrast(hex(fg, theme), hex(bg, theme));
    assert.ok(ratio >= min, `${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
  };
  for (const theme of ['dark', 'light']) {
    for (const bg of ['surface-0', 'surface-1', 'surface-2']) {
      atLeast('ink', bg, theme, 4.5);
      atLeast('ink-muted', bg, theme, 4.5);
    }
    atLeast('accent', 'surface-0', theme, 3);
    atLeast('focus', 'surface-0', theme, 3);
  }
});

test('ink variants of the hues pass as small text', () => {
  for (const theme of ['dark', 'light']) {
    for (const name of ['accent-ink', 'success-ink']) {
      for (const bg of ['surface-0', 'surface-1', 'surface-2']) {
        const ratio = contrast(hex(name, theme), hex(bg, theme));
        assert.ok(ratio >= 4.5, `${theme}: ${name} on ${bg} is ${ratio.toFixed(2)}, needs 4.5`);
      }
    }
  }
});

test('css exposes the type families', () => {
  const css = buildCss(tokens);
  for (const key of ['display', 'body', 'mono']) {
    assert.ok(tokens.type.families[key], `no type.families.${key}`);
    assert.ok(css.includes(`  --font-${key}: ${tokens.type.families[key]};`), key);
  }
});

test('css labels the font families provisional', () => {
  assert.match(
    buildCss(tokens),
    /\/\*[^*]*provisional[^*]*WRLD Gothic Bold[^*]*WRLD Mono[^*]*\*\/\n  --font-display:/i,
  );
});

test('css in sync', () => {
  assert.equal(buildCss(tokens), read('tokens/tokens.css'));
});
