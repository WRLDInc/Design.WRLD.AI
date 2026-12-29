// Generates tokens/tokens.css from tokens/tokens.json.
// `--check` writes nothing and exits 1 when the CSS on disk is stale.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Families whose values may differ per theme.
const THEMED = ['color', 'shadow'];

/** CSS custom properties for a parsed tokens.json. Aliases become var(--name). */
export function buildCss(tokens) {
  const [first, ...rest] = tokens.color.themes.map((theme) => theme.id);
  const declare = ({ name }, value) => `  --${name}: ${value.replace(/^\{(.+)\}$/, 'var(--$1)')};`;
  const block = (selector, lines) => `${selector} {\n${lines.join('\n')}\n}\n`;

  // Every theme block repeats every themed token, so aliases re-resolve on
  // whichever element carries data-theme.
  const themeBlock = (selector, theme) =>
    block(
      selector,
      THEMED.flatMap((family) => tokens[family].tokens).map((token) => {
        const { value } = token;
        return declare(token, typeof value === 'string' ? value : (value[theme] ?? value[first]));
      }),
    );

  const flat = Object.entries(tokens)
    .filter(([family, body]) => !THEMED.includes(family) && Array.isArray(body.tokens))
    .flatMap(([, body]) => body.tokens)
    .map((token) => declare(token, String(token.value)));

  const fontFamilies = [
    '  /* Fonts are provisional stand-ins for WRLD Gothic Bold (display) and WRLD Mono (mono). */',
    ...Object.entries(tokens.type.families).map(([key, stack]) => `  --font-${key}: ${stack};`),
  ];

  return [
    '/* WRLD.AI - generated from tokens.json */\n',
    themeBlock(`:root,\n[data-theme="${first}"]`, first),
    ...rest.map((theme) => themeBlock(`[data-theme="${theme}"]`, theme)),
    block(':root', [...flat, ...fontFamilies]),
  ].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const source = fileURLToPath(new URL('../tokens/tokens.json', import.meta.url));
  const target = fileURLToPath(new URL('../tokens/tokens.css', import.meta.url));
  const css = buildCss(JSON.parse(readFileSync(source, 'utf8')));

  if (!process.argv.includes('--check')) {
    writeFileSync(target, css);
  } else if (readFileSync(target, 'utf8') !== css) {
    console.error('tokens/tokens.css is stale: run `npm run tokens`');
    process.exitCode = 1;
  }
}
