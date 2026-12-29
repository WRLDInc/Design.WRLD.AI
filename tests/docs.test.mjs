import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contrast, listAuthoredFiles, STARTER_PAGE } from './_util.mjs';

const root = new URL('..', import.meta.url);
const path = (rel, base = root) => fileURLToPath(new URL(rel, base));
const read = (rel) => (existsSync(path(rel)) ? readFileSync(path(rel), 'utf8') : '');

const DOCS = [
  'README.md', 'CLAUDE.md', 'SKILL.md', 'brand/wrld-ai.md', 'brand/CLAUDE.md',
  'assets/logos/README.md', 'docs/CHANGELOG.md',
];
const POSITIONING = 'Managed Intelligence. Measurable Efficiency.';
const APPROVED_CLAIMS = [
  'Agents built on OpenAI and Microsoft Copilot platforms.',
  'Tuned on a client-by-client basis by the WRLD team.',
  'Automates repetitive tasks and surfaces insights from your data.',
  'Integrates with Microsoft 365 and the Power Platform.',
];

const tokens = JSON.parse(read('tokens/tokens.json'));
const names = new Set(
  Object.values(tokens).flatMap((family) => family?.tokens ?? []).map((token) => token.name),
);
const styles = tokens.type.groups.flatMap((group) => group.styles);
const colors = new Map(tokens.color.tokens.map((token) => [token.name, token.value]));
/** Hex value of a color token in a theme, aliases followed. */
function hex(name, theme) {
  const value = colors.get(name);
  const themed = typeof value === 'string' ? value : value?.[theme];
  const alias = themed?.match(/^\{(.+)\}$/)?.[1];
  return alias ? hex(alias, theme) : themed;
}

const withoutFences = (text) => text.replace(/^```[\s\S]*?^```/gm, '');
const codeSpans = (text) => [...withoutFences(text).matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
/** Cells of every table row in `text` whose first cell is one backticked name. */
const tokenRows = (text) =>
  text
    .split('\n')
    .filter((line) => /^\| `[^`]+` \|/.test(line))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim().replaceAll('`', '')));
const section = (text, heading) => text.split(/^## /m).find((part) => part.startsWith(`${heading}\n`)) ?? '';

test('every doc exists', () => {
  assert.deepEqual(DOCS.filter((doc) => read(doc) === ''), []);
});

test('README sections, in order', () => {
  const headings = [...withoutFences(read('README.md')).matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(headings, [
    'Positioning', 'Voice', 'Color', 'Typography', 'Marks', 'Clear space and minimum size',
    'Iconography', 'Components', 'Using this system', 'Changes from WRLD.Design',
  ]);
});

// Any lone kebab-case or single lowercase word in backticks reads as a token name.
test('every token name cited in the README exists', () => {
  const themes = new Set(tokens.color.themes.map((theme) => theme.id));
  const cited = codeSpans(read('README.md'))
    .map((span) => span.replace(/^--/, ''))
    .filter((span) => /^[a-z][a-z0-9]*(-[a-z0-9]+)*(-\*)?$/.test(span) && !themes.has(span));
  assert.ok(cited.length > 0, 'README cites no tokens');
  const all = [...names, ...styles.map((style) => style.name)];
  const known = (name) =>
    name.endsWith('*') ? all.some((n) => n.startsWith(name.slice(0, -1))) : all.includes(name);
  assert.deepEqual(cited.filter((name) => !known(name)), []);
});

test('every var() in the docs is a real custom property', () => {
  const fonts = Object.keys(tokens.type.families).map((key) => `font-${key}`);
  for (const doc of DOCS) {
    const used = [...read(doc).matchAll(/var\(--([\w-]+)\)/g)].map((m) => m[1]);
    assert.deepEqual(used.filter((name) => !names.has(name) && !fonts.includes(name)), [], doc);
  }
});

test('palette table: values and contrast ratios are right', () => {
  const rows = tokenRows(section(read('README.md'), 'Color')).filter((row) => /^#/.test(row[1]) && row.length === 5);
  assert.deepEqual(
    rows.map(([name]) => name),
    ['electric-blue', 'cyan', 'warm-amber', 'ultraviolet', 'optimization-lime', 'white', 'near-black'],
  );
  for (const [name, value, , onDark, onWhite] of rows) {
    assert.equal(value, hex(name, 'dark'), name);
    assert.equal(onDark, `${contrast(value, hex('near-black', 'dark')).toFixed(2)}:1`, `${name} on near-black`);
    assert.equal(onWhite, `${contrast(value, hex('white', 'dark')).toFixed(2)}:1`, `${name} on white`);
  }
});

test('role table: dark and light values are right', () => {
  const rows = tokenRows(section(read('README.md'), 'Color')).filter((row) => /^#/.test(row[1]) && row.length === 4);
  const roles = [...colors.keys()].slice(7, [...colors.keys()].indexOf('mark-blue'));
  assert.deepEqual(rows.map(([name]) => name).sort(), roles.sort());
  for (const [name, dark, light] of rows) {
    assert.deepEqual([dark, light], [hex(name, 'dark'), hex(name, 'light')], name);
  }
});

test('type table: names and values are right', () => {
  const rows = section(read('README.md'), 'Typography')
    .split('\n')
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim().replaceAll('`', '')))
    .filter((row) => row.length === 5 && /^[\d.]+rem$/.test(row[2]));
  assert.deepEqual(
    rows.map(([, ...values]) => values),
    styles.map((style) => [style.name, style.fontSize, style.lineHeight, style.fontWeight]),
  );
});

test('starter page in the README is a complete document', () => {
  const page = read('README.md').match(/^```html\n([\s\S]*?)^```/m)?.[1] ?? '';
  for (const [part, pattern] of Object.entries(STARTER_PAGE)) assert.match(page, pattern, part);
  assert.deepEqual(
    [...page.matchAll(/href="([^"]+)"/g)].map((m) => m[1]),
    ['colors_and_type.css', 'components/components.css'],
  );
});

test('every assets/ path cited exists', () => {
  for (const doc of DOCS) {
    const cited = [...read(doc).matchAll(/(?<![\w/.-])assets\/[\w./-]*/g)].map((m) => m[0].replace(/\.$/, ''));
    assert.deepEqual(cited.filter((file) => !existsSync(path(file))), [], doc);
  }
  assert.match(read('README.md'), /assets\/logos\/svg\/\S+\.svg/);
});

test('every relative link resolves', () => {
  for (const doc of DOCS) {
    const links = [...read(doc).matchAll(/\]\(([^)#\s]+)[^)]*\)/g)].map((m) => m[1]);
    const local = links.filter((href) => !/^[a-z]+:/.test(href));
    const here = new URL(doc, root);
    assert.deepEqual(local.filter((href) => !existsSync(path(href, here))), [], doc);
  }
});

test('logo README lists every SVG and every favicon file, and nothing else', () => {
  const spans = codeSpans(read('assets/logos/README.md'));
  for (const folder of ['svg', 'favicons']) {
    const listed = spans.filter((span) => span.startsWith(`${folder}/`) && span !== `${folder}/`);
    const present = readdirSync(path(`assets/logos/${folder}/`)).map((file) => `${folder}/${file}`);
    assert.deepEqual([...new Set(listed)].sort(), present.sort());
  }
});

test('positioning line and approved claims are quoted exactly', () => {
  for (const doc of ['README.md', 'brand/wrld-ai.md']) {
    const text = read(doc);
    assert.ok(text.includes(POSITIONING), `${doc}: positioning line`);
    assert.ok(text.includes('WRLD.AI - Managed AI Service Provider'), `${doc}: descriptor`);
    for (const claim of APPROVED_CLAIMS) assert.ok(text.includes(claim), `${doc}: ${claim}`);
  }
  assert.doesNotMatch(read('brand/wrld-ai.md'), /neural network diagram/i);
  assert.match(read('brand/CLAUDE.md'), /^\| \*\*WRLD\.AI\*\* \| Managed AI Service Provider \|/m);
});

test('fonts are called provisional wherever they are named', () => {
  // brand/CLAUDE.md names Ubuntu Mono as the parent brand's own face, which is final.
  for (const doc of DOCS.filter((name) => name !== 'brand/CLAUDE.md')) {
    if (/Barlow|Ubuntu Mono/.test(read(doc))) assert.match(read(doc), /provisional/i, doc);
  }
});

test('docs are plain ASCII and carry no contact or registration details', () => {
  for (const doc of DOCS) {
    const text = read(doc);
    assert.doesNotMatch(text, /[^\x00-\x7F]/, `${doc}: non-ASCII character`);
    assert.doesNotMatch(text, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, `${doc}: email address`);
    assert.doesNotMatch(text, /\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/, `${doc}: phone number`);
    assert.doesNotMatch(text, /\b(EIN|DUNS)\b|\b\d{2}-\d{7}\b/, `${doc}: registration number`);
  }
});

// These files are published. Notes for WRLD's own team stay in WRLDInc/DesignSystem.
test('brand files carry no internal notes', () => {
  const internal = /internal|reserved|plumbing|provisioning|staging|lead generation|confirm scope|WRLD\.(Dev|Systems)\b/i;
  for (const doc of ['README.md', 'brand/wrld-ai.md', 'brand/CLAUDE.md']) {
    assert.deepEqual(read(doc).split('\n').filter((line) => internal.test(line)), [], doc);
  }
});

// The canonical brief supports no claim about it yet.
test('federation brief names WRLD.One and claims nothing for it', () => {
  const rows = read('brand/CLAUDE.md').split('\n').filter((line) => line.startsWith('| **WRLD.One**'));
  assert.deepEqual(rows, ['| **WRLD.One** | WRLD brand | Ask Ridgeway Lawrence before writing about it |']);
});

test('README and brief list the same claims for sign-off, and say who signs off', () => {
  const list = (doc, heading) => {
    const part = read(doc).split(/^#{2,3} /m).find((text) => text.startsWith(`${heading}\n`)) ?? '';
    assert.match(part, /Ridgeway Lawrence \(@Ridgelawrence on GitHub\)/, doc);
    return part.split('\n').filter((line) => line.startsWith('- '));
  };
  const brief = list('brand/wrld-ai.md', 'Claims that need sign-off');
  assert.ok(brief.length > 0, 'brief lists nothing');
  assert.deepEqual(list('README.md', 'What needs sign-off'), brief);
});

// Example copy may only name tools the approved claims cover.
test('ClickUp, which is not an approved integration, is in no published text', () => {
  const published = listAuthoredFiles(path('.'))
    .map((file) => relative(path('.'), file).split(sep).join('/'))
    .filter((file) => !/^(tests|docs)\//.test(file));
  assert.deepEqual(published.filter((file) => /clickup/i.test(read(file))), []);
});

// 24/7 and SLA-backed are parent-brand claims, and WRLD.AI needs sign-off for both.
test('federation brief keeps parent-brand service claims out of WRLD.AI copy', () => {
  const lines = read('brand/CLAUDE.md').split('\n');
  const row = lines.find((line) => line.startsWith('| **WRLD.Support**'));
  assert.match(row, /24\/7.*SLA-backed.*parent-brand claim/i);
  const note = lines.find((line) => line.startsWith('**Parent-brand claims.**')) ?? '';
  assert.match(note, /24\/7.*SLA-backed.*WRLD\.AI.*sign-off/);
});

test('SKILL.md and CLAUDE.md name every group of artwork tokens', () => {
  const artwork = tokens.color.tokens.filter((token) => token.usage.startsWith('Artwork only.'));
  const groups = new Set(artwork.map(({ name }) => (name.startsWith('favicon-tile') ? 'favicon-tile' : `${name.split('-')[0]}-`)));
  assert.ok(groups.has('favicon-tile'));
  for (const doc of ['SKILL.md', 'CLAUDE.md']) {
    for (const group of groups) assert.ok(read(doc).includes(`\`${group}`), `${doc}: ${group}`);
  }
});

test('changelog has a dated section for the package version', () => {
  const { version } = JSON.parse(read('package.json'));
  assert.match(read('docs/CHANGELOG.md'), new RegExp(`^## \\[${version.replaceAll('.', '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm'));
  assert.doesNotMatch(read('docs/CHANGELOG.md'), /^- .*\n\n- /m, 'blank line inside a list');
});

test('README and SKILL.md cover the components that exist', () => {
  const css = read('components/components.css');
  const folders = readdirSync(path('components/'), { withFileTypes: true }).filter((e) => e.isDirectory());
  const listed = section(read('README.md'), 'Components');
  for (const { name } of folders) assert.ok(listed.includes(`| ${name} |`), `README: ${name}`);
  for (const doc of ['README.md', 'SKILL.md']) {
    assert.ok(read(doc).includes('components/components.css'), doc);
    const cited = [...read(doc).matchAll(/\.(wai-[a-z][\w-]*)/g)].map((m) => m[1]);
    assert.deepEqual(cited.filter((name) => !new RegExp(`\\.${name}(?![\\w-])`).test(css)), [], doc);
  }
});

test('success note sends icons on light to success-ink', () => {
  assert.ok(contrast(hex('success', 'light'), hex('surface-0', 'light')) < 3);
  const { usage } = tokens.color.tokens.find((token) => token.name === 'success');
  assert.match(usage, /icons on light[^.]*success-ink|On light[^.]*success-ink[^.]*icons/i);
});
