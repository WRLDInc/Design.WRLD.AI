import { readdirSync } from 'node:fs';
import { extname, join } from 'node:path';

const AUTHORED = new Set([
  '.md', '.html', '.css', '.json', '.mjs', '.js', '.txt', '.jsonc', '.svg', '.webmanifest',
]);
// Skipped wherever they appear.
const SKIP_ANYWHERE = new Set(['node_modules', '.git']);
// Skipped only at the repo root.
const SKIP_AT_ROOT = new Set(['dist', '.superpowers', '.claude', 'source', '.wrangler']);

/**
 * Every hand-authored text file under root, as sorted paths joined onto root.
 * Third-party license texts (fonts/*.txt) and LICENSE are not ours to edit.
 */
export function listAuthoredFiles(root) {
  const found = [];
  const walk = (dir, rel) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const { name } = entry;
      if (entry.isDirectory()) {
        if (SKIP_ANYWHERE.has(name) || (rel === '' && SKIP_AT_ROOT.has(name))) continue;
        walk(join(dir, name), rel === '' ? name : `${rel}/${name}`);
      } else if (entry.isFile() && AUTHORED.has(extname(name).toLowerCase())) {
        if (rel === 'fonts' && extname(name).toLowerCase() === '.txt') continue;
        found.push(join(dir, name));
      }
    }
  };
  walk(root, '');
  return found.sort();
}

/** WCAG 2.x contrast ratio between two #rrggbb colors. */
export function contrast(hexA, hexB) {
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(hexA), luminance(hexB)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
