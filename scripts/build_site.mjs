// Assembles https://design.wrld.ai into ./dist and checks it.
//
// Pages link files by their place in the repository, so dist/ mirrors the
// repository layout. Only what PUBLISH lists is copied: the brand board, the
// tests and the tooling must never reach the public site. The build fails
// when a published file points at something that is not there.
//
// Run: npm run build
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const ORIGIN = 'https://design.wrld.ai';

/** Everything that ships, besides the web root files in deploy/. */
export const PUBLISH = [
  'tokens', 'fonts', 'assets', 'components', 'colors_and_type.css', 'README.md', 'brand',
];

// The kinds of file those may hold. Anything else is a stray, such as a design
// source or a draft, and stops the build.
const SHIPS = new Set([
  '.css', '.html', '.ico', '.json', '.md', '.png', '.svg', '.ttf', '.txt', '.webmanifest',
]);

/** Every file under dir, as sorted paths with forward slashes. */
function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

// How each kind of file points at others. Links to this site's own address
// are checked in all of them, so canonical, card and llms.txt links count too.
const OWN_URL = /https:\/\/design\.wrld\.ai(?:\/[^\s"'`<>()[\]]*)?/g;
const REPO_LINK = /https:\/\/github\.com\/WRLDInc\/Design\.WRLD\.AI\/(?:blob|tree)\/main\/[^\s"'`<>()[\]]*/g;
const CSS_REFS = [/url\(\s*["']?([^"')]+)["']?\s*\)/g, /@import\s+["']([^"']+)["']/g];
const REFS = {
  '.html': CSS_REFS,
  '.css': CSS_REFS,
  '.md': [/\]\(([^)\s]+)[^)]*\)/g],
  '.webmanifest': [/"src"\s*:\s*"([^"]+)"/g],
  '.txt': [],
  '.js': [],
  '.json': [],
};

// Attributes that hold ids of elements on the same page.
const ID_ATTRIBUTES = 'for|popovertarget|data-copy-from|aria-(?:labelledby|describedby|controls)';

/** Values of the named HTML attributes, quoted either way or not at all. */
function attributeValues(html, names) {
  const pattern = new RegExp(`\\s(?:${names})\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'gi');
  return [...html.matchAll(pattern)].map((m) => (m[1] ?? m[2] ?? m[3]).trim());
}

/**
 * Every reference in a site folder that nothing answers: [{ file, ref }].
 * Links to files on GitHub are looked up in repo.
 */
export function findBrokenReferences(dir, repo = REPO) {
  const top = resolve(dir);
  const isFile = (path) => existsSync(path) && statSync(path).isFile();
  const isFolder = (path) => existsSync(path) && statSync(path).isDirectory();
  const hasId = (file, id) => attributeValues(readFileSync(file, 'utf8'), 'id').includes(id);

  // Cloudflare serves /page from page.html and /folder/ from its index.html.
  // A folder without one is a 404, even though it exists on disk.
  const served = (path) =>
    [path, `${path}.html`, join(path, 'index.html')].find((candidate) => isFile(candidate));

  const resolves = (file, ref) => {
    const [path, id] = ref.replace(ORIGIN, '').split('#');
    const name = decodeURIComponent(path.split('?')[0]);
    const fromRoot = name.startsWith('/') || ref.startsWith(ORIGIN);
    const target = name === '' && !ref.startsWith(ORIGIN)
      ? join(top, file)
      : resolve(fromRoot ? top : join(top, dirname(file)), `./${name}`);
    if (target !== top && !target.startsWith(top + sep)) return false;
    const hit = served(target);
    if (!hit) return false;
    return !id || extname(hit) !== '.html' || hasId(hit, id);
  };

  // GitHub shows files under /blob/ and folders under /tree/.
  const inRepo = (url) => {
    const [, kind, path] = url.match(/\/(blob|tree)\/main\/([^#?]*)/);
    return (kind === 'blob' ? isFile : isFolder)(join(repo, decodeURIComponent(path)));
  };

  const broken = [];
  for (const file of listFiles(top)) {
    const patterns = REFS[extname(file)];
    if (!patterns) continue;
    const text = readFileSync(join(top, file), 'utf8');
    const urls = (pattern) => [...text.matchAll(pattern)].map((m) => m[0].replace(/[.,;:]+$/, ''));
    const isHtml = extname(file) === '.html';
    const links = isHtml ? attributeValues(text, 'href|src') : [];
    const ids = isHtml ? attributeValues(text, ID_ATTRIBUTES).flatMap((value) => value.split(/\s+/)) : [];
    const local = patterns
      .flatMap((pattern) => [...text.matchAll(pattern)].map((m) => m[1].trim()))
      .concat(links, ids.map((id) => `#${id}`))
      // "#" alone is a stand-in link in the component previews.
      .filter((ref) => ref !== '' && ref !== '#' && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref));
    for (const ref of new Set([...local, ...urls(OWN_URL)])) {
      if (!resolves(file, ref)) broken.push({ file, ref });
    }
    for (const ref of new Set(urls(REPO_LINK))) {
      if (!inRepo(ref)) broken.push({ file, ref });
    }
  }
  return broken;
}

/** Builds root/dist from scratch. Throws when anything is missing. */
export function build(root = REPO) {
  const dist = join(root, 'dist');
  const missing = [...PUBLISH, 'deploy'].filter((entry) => !existsSync(join(root, entry)));
  if (missing.length > 0) throw new Error(`Nothing to publish at: ${missing.join(', ')}`);

  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist);
  const copy = (from, to) =>
    cpSync(join(root, from), to, { recursive: true, filter: (path) => !basename(path).startsWith('.') });
  for (const entry of PUBLISH) copy(entry, join(dist, entry));
  const strays = listFiles(dist).filter((file) => !SHIPS.has(extname(file).toLowerCase()));
  if (strays.length > 0) throw new Error(`Not a kind of file the site publishes: ${strays.join(', ')}`);
  copy('deploy', dist);

  const broken = findBrokenReferences(dist, root);
  if (broken.length > 0) {
    const lines = broken.map(({ file, ref }) => `  ${file} -> ${ref}`);
    throw new Error(`${broken.length} dead reference(s) in dist/:\n${lines.join('\n')}`);
  }
  return { files: listFiles(dist) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const { files } = build();
    console.log(`Built dist/ with ${files.length} files. Every reference resolves.`);
  } catch (error) {
    console.error(`Build failed. ${error.message}`);
    process.exitCode = 1;
  }
}
