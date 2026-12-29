import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listAuthoredFiles } from './_util.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

// En dash, em dash, curly single and double quotes, ellipsis.
const BANNED_PUNCTUATION = /[\u2013\u2014\u2018\u2019\u201C\u201D\u2026]/;
const BANNED_TERM = /ai[- ]powered/i;

function findLines(files, pattern) {
  const hits = [];
  for (const file of files) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (pattern.test(line)) hits.push(`${relative(root, file)}:${i + 1}`);
      });
  }
  return hits;
}

test('no non-ASCII punctuation in authored files', () => {
  const files = listAuthoredFiles(root);
  assert.ok(files.length > 0, 'no authored files found');
  const hits = findLines(files, BANNED_PUNCTUATION);
  assert.equal(hits.length, 0, `non-ASCII punctuation at:\n${hits.join('\n')}`);
});

test('the banned term is caught with a hyphen or a space', () => {
  for (const text of ['AI-powered', 'an ai powered agent']) assert.match(text, BANNED_TERM);
  assert.doesNotMatch('AI-assisted', BANNED_TERM);
});

test('never says AI-powered', () => {
  // tests/ and docs/superpowers/ (local planning notes, git-ignored) have to name the banned term.
  const files = listAuthoredFiles(root).filter((file) => {
    const path = relative(root, file).split(sep).join('/');
    return !path.startsWith('tests/') && !path.startsWith('docs/superpowers/');
  });
  assert.ok(files.length > 0, 'no authored files found');
  const hits = findLines(files, BANNED_TERM);
  assert.equal(hits.length, 0, `say "AI-assisted" instead, at:\n${hits.join('\n')}`);
});

// The board is git-ignored (never published), so only its checksum is tracked.
test('board image matches its recorded checksum', (t) => {
  const readme = readFileSync(join(root, 'source', 'README.md'), 'utf8');
  const recorded = readme.match(/\b[0-9a-f]{64}\b/)?.[0];
  assert.ok(recorded, 'source/README.md records no SHA-256');

  const board = join(root, 'source', 'WRLD_AI_Mockups.jpg');
  if (!existsSync(board)) {
    t.skip('source/WRLD_AI_Mockups.jpg is not in this checkout (git-ignored)');
    return;
  }
  const actual = createHash('sha256').update(readFileSync(board)).digest('hex');
  assert.equal(actual, recorded);
});
