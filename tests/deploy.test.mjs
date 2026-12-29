import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(root, rel), 'utf8');

/** wrangler.jsonc without its comments. Strings are matched first, so "//" inside one survives. */
const config = () =>
  JSON.parse(read('wrangler.jsonc').replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '$1'));

test('the Worker keeps its name, date and domain', () => {
  const { name, compatibility_date: date, routes } = config();
  assert.equal(name, 'wrldaidesign');
  assert.equal(date, '2026-12-01');
  assert.deepEqual(routes, [{ pattern: 'design.wrld.ai', custom_domain: true }]);
});

test('the Worker only serves the built site', () => {
  const worker = config();
  assert.equal(worker.main, undefined);
  assert.deepEqual(worker.assets, {
    directory: './dist',
    html_handling: 'auto-trailing-slash',
    not_found_handling: '404-page',
  });
});

test('there is no second public address', () => {
  const worker = config();
  assert.equal(worker.workers_dev, false);
  assert.equal(worker.preview_urls, false);
});

test('no account or zone ID is committed', () => {
  assert.doesNotMatch(read('wrangler.jsonc'), /account_id|zone_id|\b[0-9a-f]{32}\b/);
  assert.doesNotMatch(read('docs/CLOUDFLARE_DEPLOY.md'), /\b[0-9a-f]{32}\b/);
});

// Neither is true before Workers Builds is connected, or false after.
test('nothing claims that a push already deploys', () => {
  assert.match(read('wrangler.jsonc'), /Once Workers Builds is connected/);
  assert.match(read('CLAUDE.md'), /^\| `npm run deploy` \|.*Once Workers Builds is connected/m);
  const [opening] = read('docs/CLOUDFLARE_DEPLOY.md').split('```mermaid');
  assert.match(opening, /Once Workers Builds is connected/);
  assert.doesNotMatch(read('docs/CLOUDFLARE_DEPLOY.md'), /does not exist until/);
});

test('the package cannot be published to npm', () => {
  assert.equal(JSON.parse(read('package.json')).private, true);
});

test('Python packages are pinned', () => {
  const lines = read('scripts/requirements.txt').split('\n').filter((line) => line && !line.startsWith('#'));
  assert.deepEqual(lines.filter((line) => !/^[\w-]+==[\d.]+$/.test(line)), []);
  const pinned = lines.map((line) => line.split('==')[0]).sort();
  assert.deepEqual(pinned, ['fonttools', 'numpy', 'opencv-python', 'pillow', 'resvg_py', 'scipy', 'skia-pathops']);
  assert.match(read('CLAUDE.md'), /scripts\/requirements\.txt/);
});

test('CI tests and builds on pushes and pull requests to main', () => {
  const workflow = read('.github/workflows/validate.yml');
  assert.match(workflow, /^ {2}push:\n {4}branches: \[main\]$/m);
  assert.match(workflow, /^ {2}pull_request:\n {4}branches: \[main\]$/m);
  assert.match(workflow, /uses: actions\/checkout@v7$/m);
  assert.match(workflow, /uses: actions\/setup-node@v7$/m);
  assert.match(workflow, /node-version: '22'/);
  assert.match(workflow, /^ +- run: npm test$/m);
  assert.match(workflow, /^ +- run: node scripts\/build_site\.mjs$/m);
});
