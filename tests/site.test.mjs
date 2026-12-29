import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { contrast, STARTER_PAGE } from './_util.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const ORIGIN = 'https://design.wrld.ai';
const POSITIONING = 'Managed Intelligence. Measurable Efficiency.';

let site;
let files = [];
let html = '';
let notFound = '';
let headers = [];

before(async () => {
  site = await import('../scripts/build_site.mjs');
  ({ files } = site.build());
  html = read('index.html');
  notFound = read('404.html');
  headers = parseHeaders(read('_headers'));
});

const read = (rel) => readFileSync(join(dist, rel), 'utf8');
const decode = (text) =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const textOf = (markup) => decode(markup.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const tags = (markup, name) => [...markup.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((m) => m[0]);
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
/** Markup of one page section. Sections are never nested. */
const section = (id) => html.match(new RegExp(`<section\\b[^>]*\\sid="${id}"[\\s\\S]*?</section>`))?.[0] ?? '';

const tokens = JSON.parse(readFileSync(join(root, 'tokens/tokens.json'), 'utf8'));
const colors = new Map(tokens.color.tokens.map((token) => [token.name, token.value]));
function hex(name, theme) {
  const value = colors.get(name);
  const themed = typeof value === 'string' ? value : value?.[theme];
  const alias = themed?.match(/^\{(.+)\}$/)?.[1];
  return alias ? hex(alias, theme) : themed;
}

// ---------------------------------------------------------------- build

test('build succeeds and every reference resolves', () => {
  assert.ok(files.includes('index.html'));
  assert.deepEqual(files, [...files].sort());
  assert.deepEqual(files.filter((file) => !existsSync(join(dist, file))), []);
  assert.deepEqual(site.findBrokenReferences(dist), []);
});

test('the reference check catches each kind of dead reference', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wai-site-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const put = (file, text) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  put('ok.css', '@import "./deep/ok.css"; a { background: url(data:image/png;base64,AA) }');
  put('deep/ok.css', 'a { src: url("../ok.txt") }');
  put('ok.txt', 'https://design.wrld.ai/ok.css. mailto: https://example.com/nope');
  put('index.html', '<a href="/deep/page#here">x</a><a href="#top" id="top">y</a><a href="https://example.com/x">z</a>');
  put('deep/page.html', '<p id="here"><img src="../ok.txt?v=1">');
  put('quotes.html', "<a href='/ok.css'>x</a><img src=ok.txt><a href=#z>y</a><p id=z>");
  put('ids.html', [
    '<button popovertarget="m">x</button><nav id="m" aria-labelledby="h1 h2"></nav><b id="h1"></b><b id="h2"></b>',
    '<a href="https://github.com/WRLDInc/Design.WRLD.AI/blob/main/deep/ok.css">x</a>',
    '<a href="https://github.com/WRLDInc/Design.WRLD.AI/tree/main/deep">x</a>',
    '<a href="https://github.com/WRLDInc/Design.WRLD.AI/issues/new">x</a><a href="https://github.com/WRLDInc/Design.WRLD.AI">x</a>',
  ].join('\n'));
  assert.deepEqual(site.findBrokenReferences(dir, dir), []);

  put('bad-quotes.html', "<a href='/gone-single'>x</a><img src=gone-bare><a href=#gone-bare-id>y</a>");
  put('bad-ids.html', [
    '<button popovertarget="gone-menu" data-copy-from="gone-copy">x</button>',
    '<p id="here" aria-labelledby="here gone-label" aria-controls="gone-control" aria-describedby=\'gone-hint\'></p>',
    '<label for="gone-field"></label>',
  ].join('\n'));
  put('bad-github.md', [
    '[x](https://github.com/WRLDInc/Design.WRLD.AI/blob/main/gone.md)',
    '[x](https://github.com/WRLDInc/Design.WRLD.AI/tree/main/gone-folder)',
    '[x](https://github.com/WRLDInc/Design.WRLD.AI/blob/main/deep)',
    '[x](https://github.com/WRLDInc/Design.WRLD.AI/tree/main/ok.css)',
  ].join('\n'));
  put('bad.html', [
    '<a href="gone-href">', '<img src="/gone-src">', '<a href="#gone-id">', '<a href="/deep/page#gone-far-id">',
    '<a href="/deep/">', '<a href="../../gone-outside">', '<meta content="https://design.wrld.ai/gone-meta">',
  ].join('\n'));
  put('bad.css', '@import "gone-import.css"; a { background: url(gone-url.svg) }');
  put('bad.md', '[x](gone-md.md) and ![y](gone-img.png)');
  put('bad.txt', 'See https://design.wrld.ai/gone-txt.');
  put('bad.webmanifest', '{"icons":[{"src":"gone-icon.png"}]}');
  const github = 'https://github.com/WRLDInc/Design.WRLD.AI';
  assert.deepEqual(site.findBrokenReferences(dir, dir).map(({ file, ref }) => `${file} ${ref}`).sort(), [
    'bad-quotes.html /gone-single', 'bad-quotes.html gone-bare', 'bad-quotes.html #gone-bare-id',
    'bad-ids.html #gone-menu', 'bad-ids.html #gone-copy', 'bad-ids.html #gone-label',
    'bad-ids.html #gone-control', 'bad-ids.html #gone-hint', 'bad-ids.html #gone-field',
    `bad-github.md ${github}/blob/main/gone.md`, `bad-github.md ${github}/tree/main/gone-folder`,
    `bad-github.md ${github}/blob/main/deep`, `bad-github.md ${github}/tree/main/ok.css`,
    'bad.css gone-import.css', 'bad.css gone-url.svg',
    'bad.html #gone-id', 'bad.html ../../gone-outside', 'bad.html /deep/', 'bad.html /deep/page#gone-far-id',
    'bad.html /gone-src', 'bad.html gone-href', 'bad.html https://design.wrld.ai/gone-meta',
    'bad.md gone-img.png', 'bad.md gone-md.md',
    'bad.txt https://design.wrld.ai/gone-txt',
    'bad.webmanifest gone-icon.png',
  ].sort());
});

test('build fails when a published file has a dead reference', (t) => {
  const fake = mkdtempSync(join(tmpdir(), 'wai-repo-'));
  t.after(() => rmSync(fake, { recursive: true, force: true }));
  for (const entry of site.PUBLISH) {
    if (entry.includes('.')) writeFileSync(join(fake, entry), '');
    else mkdirSync(join(fake, entry));
  }
  mkdirSync(join(fake, 'deploy'));
  writeFileSync(join(fake, 'deploy/index.html'), '<a href="/missing.css">x</a>');
  assert.throws(() => site.build(fake), /index\.html.*\/missing\.css/);
  writeFileSync(join(fake, 'deploy/index.html'), '');
  assert.deepEqual(site.build(fake).files, ['README.md', 'colors_and_type.css', 'index.html']);
  // Published folders carry only the kinds of file a site needs.
  mkdirSync(join(fake, 'assets/drafts'));
  writeFileSync(join(fake, 'assets/drafts/board.psd'), '');
  assert.throws(() => site.build(fake), /assets\/drafts\/board\.psd/);
  rmSync(join(fake, 'assets/drafts'), { recursive: true });
  rmSync(join(fake, 'tokens'), { recursive: true });
  assert.throws(() => site.build(fake), /tokens/);
});

test('no leaks', () => {
  const forbidden = ['.git', 'wrangler.jsonc', 'scripts', 'source', 'tests', 'docs', 'node_modules'];
  assert.deepEqual(forbidden.filter((name) => existsSync(join(dist, name))), []);
  const allowed = new Set([...site.PUBLISH, ...readdirSync(join(root, 'deploy'))]);
  assert.deepEqual(readdirSync(dist).filter((name) => !allowed.has(name)), []);
  assert.deepEqual(files.filter((file) => /(^|\/)(\.|node_modules\/)|\.jpe?g$/i.test(file)), []);
});

// ---------------------------------------------------------------- page

test('sections present in order', () => {
  const ids = tags(html, 'section').map((tag) => attr(tag, 'id')).filter(Boolean);
  assert.deepEqual(ids, ['hero', 'logo', 'color', 'type', 'tokens', 'components', 'voice', 'resources']);
  const h1 = html.match(/<h1\b[\s\S]*?<\/h1>/g);
  assert.equal(h1.length, 1);
  assert.equal(textOf(h1[0]), POSITIONING);
  assert.ok(section('hero').includes(h1[0]));
  assert.ok(html.includes('/assets/logos/svg/lockup-horizontal-color.svg'));
  assert.ok(section('hero').includes('/assets/logos/svg/catalyst-node-color.svg'));
});

test('every download link in #logo points to a file in dist', () => {
  const links = tags(section('logo'), 'a').filter((tag) => /\sdownload(\s|>|=)/.test(tag)).map((tag) => attr(tag, 'href'));
  assert.ok(links.length > 0);
  assert.deepEqual(links.filter((href) => !existsSync(join(dist, href))), []);
  for (const svg of readdirSync(join(root, 'assets/logos/svg'))) {
    const name = svg.replace('.svg', '');
    assert.ok(links.includes(`/assets/logos/svg/${svg}`), `no SVG link for ${name}`);
    assert.ok(links.includes(`/assets/logos/png/${name}-1024.png`), `no PNG link for ${name}`);
    assert.ok(section('logo').includes(`src="/assets/logos/svg/${svg}"`), `${name} is not shown`);
  }
});

// The brand book says which ground each file is drawn for.
test('every logo sits on its own ground', () => {
  const cells = section('logo').match(/<li class="file\b[\s\S]*?<\/li>/g);
  assert.equal(cells.length, readdirSync(join(root, 'assets/logos/svg')).length);
  for (const cell of cells) {
    const name = cell.match(/svg\/([\w-]+)\.svg/)[1];
    const light = /-(black|darkgrey)$|^app-icon-tile$/.test(name);
    assert.equal(cell.match(/data-theme="(\w+)"/)?.[1], light ? 'light' : 'dark', name);
  }
});

test('swatches show the token values and true contrast ratios', () => {
  const swatches = section('color').match(/<li class="swatch\b[\s\S]*?<\/li>/g);
  const shown = swatches.map((swatch) => swatch.match(/swatch--([\w-]+)/)[1]);
  assert.deepEqual(shown, ['near-black', 'white', 'electric-blue', 'cyan', 'ultraviolet', 'optimization-lime', 'warm-amber']);
  for (const [i, name] of shown.entries()) {
    const value = hex(name, 'dark');
    assert.match(swatches[i], new RegExp(`<button[^>]*data-copy="${value}"[^>]*>[\\s\\S]*${value}`), name);
    const text = textOf(swatches[i]);
    assert.ok(text.includes(` ${name} `), `${name}: token`);
    assert.ok(text.includes(`On near-black ${contrast(value, '#0F0F0F').toFixed(2)}:1`), `${name}: ${text}`);
    assert.ok(text.includes(`On white ${contrast(value, '#FFFFFF').toFixed(2)}:1`), `${name}: ${text}`);
  }
});

test('role table shows every role and its value in both themes', () => {
  const rows = section('color').match(/<tr>\s*<th scope="row"[\s\S]*?<\/tr>/g).map((row) => ({
    name: textOf(row.match(/<th[\s\S]*?<\/th>/)[0]),
    values: row.match(/#[0-9A-F]{6}/g),
  }));
  const all = [...colors.keys()];
  assert.deepEqual(rows.map((row) => row.name).sort(), all.slice(7, all.indexOf('mark-blue')).sort());
  for (const { name, values } of rows) assert.deepEqual(values, [hex(name, 'dark'), hex(name, 'light')], name);
});

test('spacing and radius values match the tokens', () => {
  const css = readFileSync(join(root, 'tokens/tokens.css'), 'utf8');
  const shown = [...section('tokens').matchAll(/<code>((?:space|radius)-[\w]+)<\/code>\s*<span[^>]*>(\d+)px/g)];
  assert.ok(shown.length >= 15, `${shown.length} shown`);
  for (const [, name, px] of shown) {
    const [, number, unit] = css.match(new RegExp(`--${name}: ([\\d.]+)(rem|px)?;`));
    assert.equal(Number(px), Number(number) * (unit === 'rem' ? 16 : 1), name);
  }
});

test('token section says what the snippet links', () => {
  const part = section('tokens');
  const linked = [...textOf(part.match(/<code id="snippet">[\s\S]*?<\/code>/)[0]).matchAll(/href="[^"]*\/([\w.]+)"/g)].map((m) => m[1]);
  assert.deepEqual(linked, ['colors_and_type.css', 'components.css']);
  assert.match(textOf(part.match(/<h2[\s\S]*?<\/h2>/)[0]), /two stylesheets/i);
});

test('starter page behind "Copy markup" is a complete document', () => {
  const page = decode(section('tokens').match(/<code id="snippet">([\s\S]*?)<\/code>/)[1]);
  for (const [part, pattern] of Object.entries(STARTER_PAGE)) assert.match(page, pattern, part);
});

test('images keep the shape of their file', () => {
  for (const img of [html, notFound].flatMap((page) => tags(page, 'img'))) {
    const src = attr(img, 'src');
    if (!src.endsWith('.svg')) continue;
    const [, , width, height] = read(src.slice(1)).match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    const [w, h] = ['width', 'height'].map((name) => Number(attr(img, name)));
    // Whole numbers, so one side may be rounded from the other.
    const off = Math.min(Math.abs(w - (h * width) / height), Math.abs(h - (w * height) / width));
    assert.ok(off <= 0.5, `${img}: the file is ${width} by ${height}`);
  }
});

// LICENSE limits use to WRLD staff, contractors and authorized partners.
test('page footer and llms.txt say who may use this, and invite no one else', () => {
  const license = 'https://github.com/WRLDInc/Design.WRLD.AI/blob/main/LICENSE';
  const footer = html.match(/<footer class="foot">[\s\S]*?<\/footer>/)[0];
  for (const text of [footer, read('llms.txt')]) {
    assert.ok(text.includes(license));
    assert.match(text, /WRLD staff, contractors and authorized partners/);
  }
  assert.doesNotMatch(read('llms.txt') + textOf(html), /any site|anyone|take what you need|free to use/i);
});

test('fonts are called provisional where they are named', () => {
  const type = textOf(section('type'));
  for (const face of ['Barlow Semi Condensed', 'Barlow', 'Ubuntu Mono', 'WRLD Gothic Bold', 'WRLD Mono']) {
    assert.ok(type.includes(face), face);
  }
  assert.ok(type.match(/provisional/gi).length >= 3);
});

test('every component is live on the page and links to its README', () => {
  const part = section('components');
  assert.doesNotMatch(part, /<iframe/);
  for (const { name } of readdirSync(join(root, 'components'), { withFileTypes: true }).filter((e) => e.isDirectory())) {
    assert.ok(part.includes(`https://github.com/WRLDInc/Design.WRLD.AI/blob/main/components/${name}/README.md`), name);
  }
  for (const block of ['btn', 'badge', 'card', 'stat', 'eyebrow', 'topbar']) {
    assert.match(part, new RegExp(`class="wai-${block}[ "]`), block);
  }
  const stats = part.match(/class="wai-stat"/g).length;
  assert.equal(part.match(/>Sample data</g).length, stats, 'every stat says it is sample data');
});

test('voice table matches the README', () => {
  const rows = [...readFileSync(join(root, 'README.md'), 'utf8').matchAll(/^\| ("[^|]+") \| ("[^|]+") \|$/gm)];
  assert.ok(rows.length >= 4);
  const voice = textOf(section('voice'));
  for (const [, write, not] of rows) for (const text of [write, not]) assert.ok(voice.includes(text), text);
  assert.ok(voice.includes(POSITIONING));
});

test('head: title, description, canonical, card and icons', () => {
  assert.match(html, /<title>WRLD\.AI Design System<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/design\.wrld\.ai\/">/);
  const meta = Object.fromEntries(tags(html, 'meta').map((tag) => [attr(tag, 'name') ?? attr(tag, 'property'), attr(tag, 'content')]));
  assert.ok(meta.description.length >= 70 && meta.description.length <= 160, `${meta.description.length} characters`);
  assert.equal(meta['twitter:card'], 'summary_large_image');
  for (const key of ['og:title', 'og:description', 'og:url', 'og:image:alt', 'twitter:title', 'twitter:description']) {
    assert.ok(meta[key], key);
  }
  for (const key of ['og:image', 'twitter:image']) assert.equal(meta[key], `${ORIGIN}/assets/social/og-card.png`);
  const card = readFileSync(join(dist, 'assets/social/og-card.png'));
  assert.equal(card.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual([card.readUInt32BE(16), card.readUInt32BE(20)], [1200, 630]);
  const rels = tags(html, 'link').map((tag) => attr(tag, 'rel'));
  for (const rel of ['icon', 'apple-touch-icon', 'manifest']) assert.ok(rels.includes(rel), rel);
});

test('pages load nothing from elsewhere and run nothing inline', () => {
  for (const page of [html, notFound]) {
    assert.match(page, /<html lang="en" data-theme="dark">/);
    assert.doesNotMatch(page, /<style|\sstyle="|\son\w+="|<script(?![^>]*\ssrc=)/);
    const loads = ['img', 'script', 'link'].flatMap((name) => tags(page, name))
      .filter((tag) => !/rel="canonical"/.test(tag))
      .map((tag) => attr(tag, 'src') ?? attr(tag, 'href'));
    assert.deepEqual(loads.filter((url) => !/^\/(?!\/)/.test(url)), []);
    for (const img of tags(page, 'img')) {
      assert.ok(attr(img, 'alt') !== undefined && attr(img, 'width') && attr(img, 'height'), img);
    }
  }
  assert.match(notFound, /<meta name="robots" content="noindex">/);
});

test('published site text is ASCII and carries no contact or registration details', () => {
  for (const file of readdirSync(join(root, 'deploy'))) {
    const text = read(file);
    assert.doesNotMatch(text, /[^\x00-\x7F]/, `${file}: non-ASCII character`);
    assert.doesNotMatch(text, /[\w.+-]+@[\w-]+\.[a-z]{2,}|mailto:|tel:/i, `${file}: contact detail`);
    assert.doesNotMatch(text, /\b(EIN|DUNS)\b|\b\d{2}-\d{7}\b|\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/, `${file}: number`);
  }
  assert.ok(textOf(html).includes('(c) 2026 WRLD Inc.'));
});

test('site.css uses tokens, never raw colors or artwork tokens', () => {
  const css = read('site.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b(?![^{]*\{)|rgba?\(|hsla?\(/i);
  assert.doesNotMatch(css, /var\(--(mark|burst|wordmark|mono|favicon)-/);
  const defined = new Set([css, read('tokens/tokens.css'), read('components/components.css')]
    .flatMap((text) => [...text.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1])));
  const used = [...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]);
  assert.deepEqual(used.filter((name) => !defined.has(name)), []);
});

test('llms.txt lists absolute URLs on this site', () => {
  const urls = [...read('llms.txt').matchAll(/https:\/\/design\.wrld\.ai\/\S*/g)].map((m) => m[0]);
  for (const path of ['/README.md', '/tokens/tokens.json', '/tokens/tokens.css', '/colors_and_type.css',
    '/components/components.css', '/assets/logos/README.md', '/brand/wrld-ai.md']) {
    assert.ok(urls.some((url) => url.startsWith(ORIGIN + path)), path);
  }
  assert.doesNotMatch(read('llms.txt'), /\]\((?!https:)/);
});

// ---------------------------------------------------------------- theme

function runSiteJs({ storage, prefersLight = false }) {
  const documentElement = { dataset: { theme: 'dark' } };
  const themeColor = { content: 'untouched' };
  const context = createContext({
    document: {
      documentElement,
      addEventListener() {},
      querySelector: (selector) => (selector === 'meta[name="theme-color"]' ? themeColor : null),
    },
    localStorage: storage,
    matchMedia: (query) => ({ matches: query.includes('light') && prefersLight }),
  });
  runInContext(read('site.js'), context);
  return { context, documentElement, themeColor };
}
const blocked = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); },
};
const memory = (saved = {}) => ({
  getItem: (key) => saved[key] ?? null,
  setItem: (key, value) => { saved[key] = String(value); },
});

test('theme toggle survives blocked storage', () => {
  const { context, documentElement } = runSiteJs({ storage: blocked });
  assert.equal(documentElement.dataset.theme, 'dark');
  context.toggleTheme();
  assert.equal(documentElement.dataset.theme, 'light');
  context.toggleTheme();
  assert.equal(documentElement.dataset.theme, 'dark');
});

test('first theme: the saved choice, then the system setting, then dark', () => {
  const themeOf = (options) => runSiteJs(options).documentElement.dataset.theme;
  assert.equal(themeOf({ storage: memory() }), 'dark');
  assert.equal(themeOf({ storage: memory(), prefersLight: true }), 'light');
  assert.equal(themeOf({ storage: blocked, prefersLight: true }), 'light');
  const saved = {};
  runSiteJs({ storage: memory(saved), prefersLight: true }).context.toggleTheme();
  assert.equal(themeOf({ storage: memory(saved), prefersLight: true }), 'dark');
  for (const key of Object.keys(saved)) saved[key] = 'purple';
  assert.equal(themeOf({ storage: memory(saved) }), 'dark');
});

// The stylesheets may still be loading, so the color cannot be read from the page.
test('browser color follows the theme at once, without waiting for the CSS', () => {
  for (const prefersLight of [false, true]) {
    const { context, documentElement, themeColor } = runSiteJs({ storage: blocked, prefersLight });
    assert.equal(themeColor.content, hex('surface-0', documentElement.dataset.theme));
    context.toggleTheme();
    assert.equal(themeColor.content, hex('surface-0', documentElement.dataset.theme));
  }
  assert.doesNotMatch(read('site.js'), /getComputedStyle/);
  for (const page of [html, notFound]) {
    assert.ok(page.indexOf('name="theme-color"') < page.indexOf('src="/site.js"'), 'meta comes before the script');
  }
});

test('the theme script runs before anything is painted', () => {
  for (const page of [html, notFound]) {
    const script = page.indexOf('<script src="/site.js"></script>');
    assert.ok(script > 0 && script < page.indexOf('</head>'), 'blocking script in <head>');
  }
});

// ---------------------------------------------------------------- _headers

/** Rules of a Cloudflare _headers file, in order. */
function parseHeaders(text) {
  const rules = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) rules.push({ path: line.trim(), set: [], unset: [] });
    else if (line.trim().startsWith('! ')) rules.at(-1).unset.push(line.trim().slice(2).toLowerCase());
    else rules.at(-1).set.push([line.trim().split(':')[0].toLowerCase(), line.trim().replace(/^[^:]+:\s*/, '')]);
  }
  return rules;
}
const PREVIEW_HOST = 'https://1a2b3c4d-wrldaidesign.example.workers.dev';
/**
 * What Cloudflare sends for a path: every matching rule applies, and repeats
 * pile up. Rules that name a host only match there.
 */
function headersFor(path, host = ORIGIN) {
  const sent = {};
  for (const rule of headers) {
    const pattern = rule.path
      .replace(/^https:\/\//, 'https:__')
      .split(/(\*|:[a-z]+)/i)
      .map((part) => (part === '*' ? '.*' : /^:[a-z]+$/i.test(part) ? '[^/.]+' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
      .join('')
      .replace('https:__', 'https://');
    const target = rule.path.startsWith('/') ? path : host + path;
    if (!new RegExp(`^${pattern}$`).test(target)) continue;
    for (const name of rule.unset) delete sent[name];
    for (const [name, value] of rule.set) (sent[name] ??= []).push(value);
  }
  return sent;
}
/** The address that answers for a file: pages are served without .html. */
const addressOf = (file) => `/${file}`.replace(/(index)?\.html$/, '');
const MISSING = [
  '/missing', '/missing.md', '/assets/missing.svg', '/assets/missing.md', '/tokens/missing.json',
  '/fonts/missing.ttf', '/components/missing.css', '/components/Missing/README.md', '/components/Missing/preview',
];

test('no address gets the same header twice, on the site or on a preview host', () => {
  const doubled = [ORIGIN, PREVIEW_HOST].flatMap((host) =>
    [...MISSING, ...files.map(addressOf)].flatMap((path) =>
      Object.entries(headersFor(path, host)).filter(([, values]) => values.length > 1)
        .map(([name]) => `${host}${path} ${name}`)));
  assert.deepEqual(doubled, []);
  for (const path of ['/', '/components/Button/preview', '/tokens/tokens.css']) {
    assert.deepEqual(headersFor(path, PREVIEW_HOST)['x-robots-tag'], ['noindex'], path);
  }
  assert.equal(headersFor('/')['x-robots-tag'], undefined);
});

test('cross-origin access, caching and content types', () => {
  const one = (path, name) => headersFor(path)[name]?.[0];
  for (const file of files.filter((name) => /^(tokens|assets|fonts|components)\/|^colors_and_type\.css$/.test(name))) {
    assert.equal(one(addressOf(file), 'access-control-allow-origin'), '*', file);
  }
  assert.equal(one('/', 'access-control-allow-origin'), undefined);
  for (const file of files.filter((name) => name.endsWith('.ttf'))) {
    assert.equal(one(`/${file}`, 'cache-control'), 'public, max-age=31536000, immutable', file);
  }
  for (const file of files.filter((name) => name.endsWith('.md'))) {
    assert.equal(one(`/${file}`, 'content-type'), 'text/markdown; charset=utf-8', file);
  }
});

// Header rules also apply to the 404 page, which answers for all of these.
test('a missing file is an HTML page that is soon asked for again', () => {
  for (const path of MISSING) {
    const sent = headersFor(path);
    assert.equal(sent['content-type'], undefined, path);
    assert.match(sent['content-security-policy'][0], /script-src 'self'/, path);
    const cache = sent['cache-control']?.[0] ?? 'max-age=0';
    assert.ok(Number(cache.match(/max-age=(\d+)/)[1]) <= 3600, `${path}: ${cache}`);
    assert.doesNotMatch(cache, /stale-while-revalidate|immutable/, path);
  }
});

test('security headers', () => {
  const sent = headersFor('/');
  assert.deepEqual(sent['x-content-type-options'], ['nosniff']);
  assert.ok(sent['referrer-policy'] && sent['permissions-policy']);
  const policy = sent['content-security-policy'][0];
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /script-src 'self'(;|$)/);
  assert.match(policy, /style-src 'self'(;|$)/);
  assert.match(policy, /frame-ancestors 'self'(;|$)/);
  assert.doesNotMatch(policy, /unsafe|https?:|\*/);
  for (const file of files) {
    assert.match(headersFor(addressOf(file))['content-security-policy'][0], /default-src 'none'.*frame-ancestors 'self'/, file);
  }
});
