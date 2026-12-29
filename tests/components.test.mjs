import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { contrast } from './_util.mjs';

const root = new URL('..', import.meta.url);
const path = (rel, base = root) => fileURLToPath(new URL(rel, base));
const read = (rel) => (existsSync(path(rel)) ? readFileSync(path(rel), 'utf8') : '');

const COMPONENTS = ['Badge', 'Button', 'Card', 'Eyebrow', 'StatTile', 'TopBar'];
const DS_CARD = /^<!-- @dsCard group="(Actions|Content|Data|Navigation)" height=(\d+) -->$/;
const THEMES = ['dark', 'light'];

const css = read('components/components.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokensCss = read('tokens/tokens.css');
const readme = (name) => read(`components/${name}/README.md`);
const preview = (name) => read(`components/${name}/preview.html`);

/** Class names used as selectors in components.css. */
const defined = new Set([...css.matchAll(/\.(wai-[\w-]+)/g)].map((m) => m[1]));

/** Value of a property for one exact selector. The last declaration wins. */
function declared(selector, property) {
  let value;
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(',').some((s) => s.trim() === selector)) continue;
    for (const line of body.split(';')) {
      const [name, ...rest] = line.split(':');
      if (name.trim() === property) value = rest.join(':').trim();
    }
  }
  return value;
}

/** Every rule in source order: one entry per selector, with its declared property names. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body], order) =>
  selectors.split(',').map((selector) => ({
    selector: selector.trim(),
    order,
    // Classes, attributes and pseudo-classes. components.css has no IDs, and buttons use no element selectors.
    specificity: (selector.match(/\.[\w-]+|\[[^\]]+\]|(?<!:):[\w-]+/g) ?? []).length,
    properties: body.split(';').map((line) => line.split(':')[0].trim()).filter(Boolean),
  })),
);

const colors = new Map(
  JSON.parse(read('tokens/tokens.json')).color.tokens.map((token) => [token.name, token.value]),
);
/** Hex value of `var(--name)` or `name` in a theme, aliases followed. */
function hex(ref, theme) {
  const name = ref.match(/^var\(--([\w-]+)\)$/)?.[1] ?? ref;
  const value = colors.get(name);
  const themed = typeof value === 'string' ? value : value?.[theme];
  const alias = themed?.match(/^\{(.+)\}$/)?.[1];
  return alias ? hex(alias, theme) : themed;
}

test('every component has a README and a preview, and nothing else is in components/', () => {
  const folders = existsSync(path('components/'))
    ? readdirSync(path('components/'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    : [];
  assert.deepEqual(folders.sort(), COMPONENTS);
  for (const name of COMPONENTS) {
    assert.deepEqual(readdirSync(path(`components/${name}/`)).sort(), ['README.md', 'preview.html']);
  }
});

test('line 1 of every preview is a dsCard comment', () => {
  for (const name of COMPONENTS) {
    const [line, doctype] = preview(name).split('\n');
    assert.match(line, DS_CARD, name);
    assert.match(doctype, /^<!doctype html>$/i, name);
  }
});

test('previews load only the two stylesheets and local images, and run no script', () => {
  for (const name of COMPONENTS) {
    const html = preview(name);
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
    assert.deepEqual(sheets, ['../../colors_and_type.css', '../components.css'], name);
    assert.doesNotMatch(html, /<script|\son\w+=|@import|url\(|(?:src|href)="(?:https?:)?\/\//i, name);
    const here = new URL(`components/${name}/`, root);
    const files = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]);
    assert.deepEqual(files.filter((file) => !existsSync(path(file, here))), [], name);
    assert.match(html, /background: var\(--surface-0\)/, name);
  }
});

test('components.css and previews take every color from a token', () => {
  assert.ok(css.trim(), 'components.css is missing or empty');
  const sources = [['components.css', css], ...COMPONENTS.map((name) => [name, preview(name)])];
  for (const [name, text] of sources) {
    assert.doesNotMatch(text, /#[0-9a-f]{3,8}\b/i, `${name}: hex literal`);
    assert.doesNotMatch(text, /\b(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(|gradient\(/i, `${name}: literal color or gradient`);
    const known = (prop) => tokensCss.includes(`--${prop}:`) || css.includes(`--${prop}:`);
    const used = [...text.matchAll(/var\(--([\w-]+)/g)].map((m) => m[1]);
    assert.deepEqual(used.filter((prop) => !known(prop)), [], `${name}: unknown custom property`);
    assert.deepEqual(used.filter((prop) => /^(mark|burst|wordmark|mono|favicon)-/.test(prop)), [], `${name}: artwork token`);
  }
});

test('READMEs, previews and components.css name the same classes', () => {
  const classes = (text) => [...text.matchAll(/(?<![\w-])wai-[\w-]*\w/g)].map((m) => m[0]);
  const documented = new Set();
  for (const name of COMPONENTS) {
    const named = classes(readme(name));
    assert.ok(named.length > 0, `${name}: README names no class`);
    named.forEach((cls) => documented.add(cls));
    assert.deepEqual(named.filter((cls) => !defined.has(cls)), [], `${name}/README.md`);
    const used = [...preview(name).matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/));
    assert.deepEqual(used.filter((cls) => cls.startsWith('wai-') && !defined.has(cls)), [], `${name}/preview.html`);
  }
  assert.deepEqual([...defined].filter((cls) => !documented.has(cls)), [], 'classes no README explains');
});

test('the planned class API exists', () => {
  const api = [
    'wai-btn', 'wai-btn--primary', 'wai-btn--secondary', 'wai-btn--ghost',
    'wai-badge', 'wai-card', 'wai-stat', 'wai-stat__delta--up', 'wai-eyebrow', 'wai-topbar',
  ];
  assert.deepEqual(api.filter((cls) => !defined.has(cls)), []);
});

test('focus rings are 2px of the focus token with a 2px gap', () => {
  const rings = [...css.matchAll(/([^{}]*:focus-visible[^{}]*)\{([^{}]*)\}/g)];
  assert.ok(rings.length > 0, 'no focus styles');
  for (const [, selector, body] of rings) {
    // The stretched card link draws its ring on ::after, so the link itself drops its own.
    if (selector.trim() === '.wai-card__link:focus-visible') continue;
    assert.match(body, /outline: 2px solid var\(--focus\)/, selector.trim());
    assert.match(body, /outline-offset: 2px/, selector.trim());
  }
  for (const target of ['.wai-btn', '.wai-topbar__home', '.wai-topbar__link']) {
    assert.equal(declared(`${target}:focus-visible`, 'outline'), '2px solid var(--focus)', target);
  }
  assert.equal(declared('.wai-card__link:focus-visible::after', 'outline'), '2px solid var(--focus)');
});

test('text colors meet 4.5:1 on their ground in both themes', () => {
  const primary = ['.wai-btn--primary', 'color', '.wai-btn--primary', 'background'];
  assert.equal(declared(primary[0], 'color'), 'var(--near-black)');
  assert.equal(declared(primary[0], 'background'), 'var(--accent)');
  // Hover and press only ever lighten the fill, which raises contrast with the near-black label.
  for (const state of ['hover', 'active']) {
    assert.match(
      declared(`.wai-btn--primary:${state}`, 'background'),
      /^color-mix\(in srgb, var\(--accent\), var\(--white\) \d+%\)$/, state,
    );
  }

  const surfaces = ['surface-0', 'surface-1', 'surface-2'];
  const pairs = [
    ['.wai-btn--primary', ['accent']],
    ['.wai-btn--secondary', surfaces],
    ['.wai-btn--ghost', surfaces],
    ['.wai-badge', ['surface-2']],
    ['.wai-badge--accent', ['surface-2']],
    ['.wai-badge--success', ['surface-2']],
    ['.wai-eyebrow', surfaces],
    ['.wai-card', ['surface-1']],
    ['.wai-card__link', ['surface-1']],
    ['.wai-stat__label', ['surface-2']],
    ['.wai-stat__delta', ['surface-2']],
    ['.wai-stat__delta--up', ['surface-2']],
    ['.wai-stat__delta--down', ['surface-2']],
    ['.wai-stat__note', ['surface-2']],
    ['.wai-topbar__link', ['surface-1', 'surface-2']],
    ['.wai-topbar__link[aria-current="page"]', ['surface-1', 'surface-2']],
  ];
  for (const [selector, grounds] of pairs) {
    const color = declared(selector, 'color');
    assert.ok(color, `${selector} sets no color`);
    for (const theme of THEMES) {
      for (const ground of grounds) {
        const ratio = contrast(hex(color, theme), hex(ground, theme));
        assert.ok(ratio >= 4.5, `${selector} on ${ground}, ${theme}: ${ratio.toFixed(2)}`);
      }
    }
  }
});

test('links are accent-ink and rising figures are success-ink', () => {
  for (const selector of ['.wai-btn--ghost', '.wai-card__link', '.wai-topbar__link']) {
    assert.equal(declared(selector, 'color'), 'var(--accent-ink)', selector);
  }
  assert.equal(declared('.wai-stat__delta--up', 'color'), 'var(--success-ink)');
});

test('corners, height and case follow the brand book', () => {
  assert.equal(declared('.wai-btn', 'border-radius'), 'var(--radius-md)');
  assert.equal(declared('.wai-badge', 'border-radius'), 'var(--radius-pill)');
  assert.equal(declared('.wai-card', 'border-radius'), 'var(--radius-lg)');
  assert.equal(declared('.wai-stat', 'border-radius'), 'var(--radius-lg)');
  assert.equal(declared('.wai-card', 'padding'), 'var(--space-6)');
  assert.equal(declared('.wai-btn', 'min-height'), '2.75rem');
  assert.equal(declared('.wai-btn', 'text-transform'), 'none');
  assert.equal(declared('.wai-eyebrow', 'text-transform'), 'uppercase');
  assert.equal(declared('.wai-eyebrow', 'font-family'), 'var(--font-mono)');
});

test('disabled styles cover the attribute and aria-disabled', () => {
  assert.ok(declared('.wai-btn:disabled', 'cursor'));
  assert.equal(declared('.wai-btn[aria-disabled="true"]', 'cursor'), declared('.wai-btn:disabled', 'cursor'));
});

test('disabled buttons ignore hover and press', () => {
  const reactions = rules.filter(({ selector }) => /^\.wai-btn\S*:(hover|active)$/.test(selector));
  assert.equal(reactions.length, 6, 'hover and press for three variants');
  for (const off of ['.wai-btn:disabled', '.wai-btn[aria-disabled="true"]']) {
    const disabled = rules.find(({ selector }) => selector === off);
    for (const reaction of reactions) {
      const label = `${off} against ${reaction.selector}`;
      const wins = disabled.specificity > reaction.specificity
        || (disabled.specificity === reaction.specificity && disabled.order > reaction.order);
      assert.ok(wins, `${label}: loses the cascade`);
      const left = reaction.properties.filter((name) => !disabled.properties.includes(name));
      assert.deepEqual(left, [], `${label}: properties it does not reset`);
    }
  }
});

test('a disabled link stays reachable by keyboard', () => {
  const links = [...readme('Button').matchAll(/<a [^>]*aria-disabled="true"[^>]*>/g)].map((m) => m[0]);
  assert.ok(links.length > 0, 'README shows no disabled link');
  for (const link of links) {
    assert.match(link, /role="link"/);
    assert.match(link, /tabindex="0"/);
    assert.doesNotMatch(link, /href=/);
  }
});

test('ghost hover shows on every surface, not only through its fill', () => {
  assert.equal(declared('.wai-btn--ghost:hover', 'text-decoration'), 'underline');
});

test('TopBar logos reserve their space', () => {
  for (const text of [readme('TopBar'), preview('TopBar')]) {
    const logos = [...text.matchAll(/<img [^>]*wai-topbar__logo[^>]*>/g)].map((m) => m[0]);
    assert.equal(logos.length, 2);
    for (const logo of logos) {
      const file = logo.match(/assets\/logos\/svg\/[\w-]+\.svg/)[0];
      const [, , w, h] = read(file).match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
      const width = Number(logo.match(/ width="(\d+)"/)?.[1]);
      const height = Number(logo.match(/ height="(\d+)"/)?.[1]);
      assert.equal(height, 36, file);
      assert.equal(width, Math.round((36 * w) / h), file);
    }
  }
});

test('StatTile rows line up through subgrid', () => {
  const lines = ['label', 'value', 'delta', 'note'];
  // Fixed rows, so a tile without a change line still keeps its note on the shared row.
  lines.forEach((line, i) => assert.equal(declared(`.wai-stat__${line}`, 'grid-row'), String(i + 1), line));
  assert.equal(declared('.wai-stats', 'display'), 'grid');
  assert.equal(declared('.wai-stats', 'row-gap'), '0', 'a row gap would leave holes for omitted lines');
  assert.equal(declared('.wai-stats > .wai-stat', 'grid-row'), `span ${lines.length}`);
  assert.equal(declared('.wai-stats > .wai-stat', 'grid-template-rows'), 'subgrid');
  // A tile outside the group stacks its own lines.
  assert.equal(declared('.wai-stat', 'display'), 'grid');
  assert.equal(declared('.wai-stat', 'grid-template-rows'), undefined);
  for (const text of [readme('StatTile'), preview('StatTile')]) assert.match(text, /class="wai-stats\b/);
});

test('TopBar shows the color lockup on dark and the black one on light', () => {
  for (const text of [readme('TopBar'), preview('TopBar')]) {
    assert.match(text, /class="wai-topbar__logo wai-topbar__logo--on-dark"[^>]*lockup-horizontal-color\.svg/);
    assert.match(text, /class="wai-topbar__logo wai-topbar__logo--on-light"[^>]*lockup-horizontal-black\.svg/);
  }
  // Inherited switches, so the nearest data-theme decides, not the outermost one.
  const shown = {
    '[data-theme="dark"]': ['block', 'none'],
    '[data-theme="light"]': ['none', 'block'],
  };
  for (const [scope, [onDark, onLight]] of Object.entries(shown)) {
    assert.equal(declared(scope, '--wai-logo-on-dark'), onDark, scope);
    assert.equal(declared(scope, '--wai-logo-on-light'), onLight, scope);
  }
  assert.equal(declared('.wai-topbar__logo--on-dark', 'display'), 'var(--wai-logo-on-dark)');
  assert.equal(declared('.wai-topbar__logo--on-light', 'display'), 'var(--wai-logo-on-light)');
});

test('StatTile examples say they are sample data, give direction in words and quote no percentage', () => {
  for (const text of [readme('StatTile'), preview('StatTile')]) {
    assert.match(text, /Sample data/);
    assert.doesNotMatch(text, /\d\s*%/);
  }
  const deltas = [...preview('StatTile').matchAll(/<p class="wai-stat__delta([^"]*)">([\s\S]*?)<\/p>/g)];
  const words = deltas.map(([, modifier, body]) => [modifier.trim(), body.replace(/<svg[\s\S]*?<\/svg>/g, '').trim()]);
  assert.ok(words.some(([mod, text]) => mod === 'wai-stat__delta--up' && /^Up /.test(text)), 'up');
  assert.ok(words.some(([mod, text]) => mod === 'wai-stat__delta--down' && /^Down /.test(text)), 'down');
  assert.ok(words.some(([mod, text]) => mod === '' && /^No change/.test(text)), 'no change');
});
