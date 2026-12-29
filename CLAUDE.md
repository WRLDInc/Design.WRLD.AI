# Working in this repository

This is the WRLD.AI design system: brand book, tokens, fonts and logos. It is public. Read [README.md](README.md) for the brand rules. This file covers how to change the repository without breaking it.

## Layout

| Path | What it is |
| --- | --- |
| `README.md` | The brand book. It is also the front page of the Claude design system, so it must make sense alone |
| `SKILL.md` | Entry point for agents that use the system in other projects |
| `brand/wrld-ai.md` | WRLD.AI positioning, claims and copy rules |
| `brand/CLAUDE.md` | Rules shared by all WRLD brands, adapted from WRLDInc/DesignSystem |
| `tokens/tokens.json` | Source of truth for color, type, spacing, radius, shadow and motion |
| `tokens/tokens.css` | Generated from it |
| `colors_and_type.css` | Font faces and base element styles, written by hand |
| `fonts/` | Font files and their licenses |
| `components/` | Starter components. `components.css` holds every style, and each folder has a `README.md` and a `preview.html` |
| `assets/logos/` | Logo files, all generated. Its README lists each one |
| `assets/social/` | The card shown when the site is shared, generated |
| `deploy/` | The site at <https://design.wrld.ai>: `index.html`, `site.css`, `site.js`, `404.html`, `llms.txt`, `robots.txt` and response headers in `_headers`. Written by hand, served from the web root |
| `source/geometry/` | Measured geometry the logos are drawn from |
| `scripts/` | Token, logo and share card generators, and `build_site.mjs`, which assembles the site. `scripts/trace/` holds the tools that measured the brand board |
| `dist/` | The built site. Git-ignored, rebuilt by every build and by `npm test` |
| `tests/` | Checks for all of the above |
| `wrangler.jsonc` | The Cloudflare Worker that serves `dist/`. Its `name` must never change |
| `.github/workflows/validate.yml` | Runs the tests and the build on pushes and pull requests to `main` |
| `docs/CLOUDFLARE_DEPLOY.md` | How the site is deployed, checked and rolled back |
| `docs/CHANGELOG.md` | What changed |

## Commands

Node 22.19 or later. The `npm` commands below use only what ships with Node, except `dev` and `deploy`, which need Wrangler (`npm ci` installs the pinned version). The image exports and `scripts/trace/` are Python: `pip install -r scripts/requirements.txt` installs the pinned packages.

| Command | What it does |
| --- | --- |
| `npm test` | Runs every check. Run it before each commit |
| `npm run tokens` | Rebuilds `tokens/tokens.css` from `tokens/tokens.json` |
| `npm run marks` | Redraws `assets/logos/svg/` from `source/geometry/` and the tokens |
| `python3 scripts/export_pngs.py` | Rebuilds `assets/logos/png/` and `assets/logos/favicons/`. Needs `resvg_py` and Pillow. Run it after `npm run marks` |
| `python3 scripts/export_social_card.py` | Redraws `assets/social/og-card.png`. Needs Pillow. Run it after the PNG export |
| `npm run build` | Assembles `dist/` and fails if anything in it points at a missing file |
| `npm run dev` | Builds, then serves `dist/` locally with its response headers |
| `npm run deploy` | Builds and publishes to <https://design.wrld.ai>. Once Workers Builds is connected, a push to `main` does this for you |
| `npx wrangler deploy --dry-run` | Checks the Worker config without publishing. Build first |

## Never edit by hand

| File | Change this instead |
| --- | --- |
| `tokens/tokens.css` | `tokens/tokens.json`, then `npm run tokens` |
| `assets/logos/svg/` | `scripts/render_marks.mjs` or the artwork tokens, then `npm run marks` |
| `assets/logos/png/` and `assets/logos/favicons/` | The SVGs, then the export script |
| `assets/social/og-card.png` | `scripts/export_social_card.py` |
| `dist/` | The file it was copied from |
| `source/geometry/` | Nothing, normally. The scripts in `scripts/trace/` measured it, and `npm run marks` writes `placements.json`. Tidying a number there changes an approved logo |

## Rules

- **The brand board stays out of git.** `source/WRLD_AI_Mockups.jpg` and every crop or overlay made from it are local only. `.gitignore` covers them. Do not force-add them, and do not copy them elsewhere in the tree.
- **The logos are approved as drawn.** Do not even out spokes, swap marks or snap artwork colors to the palette. A change to a logo, a palette color or an approved claim needs a yes from Ridgeway Lawrence (@Ridgelawrence).
- **Artwork tokens stay in artwork.** `mark-*`, `burst-*`, `wordmark-*`, `mono-*` and `favicon-tile*` never appear in interface CSS. Interface CSS uses tokens, never hex values, and a role token wherever one fits.
- **Plain ASCII punctuation in every text file.** No long dashes, curly quotes or ellipsis characters.
- **Say "AI-assisted".** `npm test` fails on the banned alternative.
- **Write `WRLD.AI` in text.** Use lowercase only in a real URL.
- **Call the fonts provisional** wherever you name them: Barlow Semi Condensed, Barlow and Ubuntu Mono.
- **Nothing private.** No email addresses, phone numbers, registration numbers, keys, client names or results.
- **Contrast.** 4.5:1 for text; 3:1 for text at 24px and up, icons and focus rings. Check both themes with `contrast()` in `tests/_util.mjs`.

## When you change something

- **A token value.** Edit the JSON, run `npm run tokens`, and update the tables in `README.md`. Tests compare them. An artwork token also needs `npm run marks` and the export script.
- **A new logo file.** Add it to `scripts/render_marks.mjs` and list it in `assets/logos/README.md`.
- **A component.** Update its `README.md` and `preview.html` with the CSS. Line 1 of a preview is its `@dsCard` comment, and `height` must fit the content at 480px wide. Look at it in both themes and at 375px. `tests/components.test.mjs` checks the rest.
- **The site.** What is published is the `PUBLISH` list in `scripts/build_site.mjs` plus `deploy/`. Nothing else ships. Scripts and styles must be files, because the security policy in `deploy/_headers` blocks inline ones. No requests to other sites. The page repeats token values, contrast ratios and the voice table; `tests/site.test.mjs` fails when they drift.
- **A Markdown file in a published folder.** Add its path to `deploy/_headers`, so it is served as Markdown.
- **A font file.** Add its name to `deploy/_headers`. Never replace a font under the same name: browsers keep it for a year.
- **A doc.** Every path, link and token name you cite must exist. `tests/docs.test.mjs` checks the README and the other entry points.
- **Anything a user of the system would notice.** Add a line to `docs/CHANGELOG.md`.
