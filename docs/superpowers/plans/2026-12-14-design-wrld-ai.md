# Design.WRLD.AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the WRLD AI design system from the brand board, publish it to the repo, the Claude Design System artifact, and design.wrld.ai.

**Architecture:** A static repo that mirrors WRLD.Design. `tokens/tokens.json` is the single source and generates the CSS. The marks are traced from the board into geometry JSON and then rendered to SVG/PNG. A zero-dependency allowlist build assembles `dist/`, which an assets-only Cloudflare Worker serves. The artifact gets the same files under `project/`.

**Tech Stack:** Node 22 built-ins (`node:test`, `node:fs`), Python 3 + Pillow + OpenCV + numpy + resvg-py (tracing and export, cloud workspace only), Wrangler 4.123.0, git.

**Spec:** `docs/superpowers/specs/2026-12-14-design-wrld-ai-design.md`

**Reference repo:** WRLD.Design, cloned read-only at `/home/claude/refs/ds-ref`. "Adapt from ds-ref" means copy the file, then change only the names, paths and values this plan gives.

**Where things run:** Everything is built and committed in the cloud clone `/home/claude/Design.WRLD.AI`. The controller (not task implementers) syncs commits to Ridge's Mac folder and pushes from there. Implementers never push. Board image: `/root/.claude/uploads/6e7fbbd8-7f7b-5fd7-bcfe-55c9a71d59b2/babb947d-image.jpg`.

## Global Constraints

- Palette, exact: electric-blue `#007FEE`, cyan `#00ADEE`, warm-amber `#EE9300`, ultraviolet `#6C5CFF`, optimization-lime `#9BE564`, white `#FFFFFF`, near-black `#0F0F0F`.
- Themes: `dark` first (primary, ground `#0F0F0F`), then `light`.
- Positioning line, exact: `Managed Intelligence. Measurable Efficiency.` Descriptor: `WRLD.AI - Managed AI Service Provider`.
- Fonts (provisional, labeled "provisional" wherever named): display Barlow Semi Condensed 600/700, body Barlow 400/500, mono Ubuntu Mono 400/700.
- Every authored text file is ASCII punctuation only: no U+2013, U+2014, U+2018, U+2019, U+201C, U+201D, U+2026.
- The word "AI-powered" never appears. Use "AI-assisted".
- Brand naming: `WRLD.AI` in prose, titles and metadata; other sub-brands likewise (`WRLD.Tech`, `WRLD.Design`, `WRLD.Host`). The wordmark artwork reads `WRLD AI`. Lowercase only in literal URLs.
- Worker name `wrldaidesign`, `compatibility_date` `2026-12-01`, custom domain `design.wrld.ai`, assets-only (no `main`).
- `dist/` must never contain `.git`, `wrangler.jsonc`, `scripts/`, `source/`, `tests/`, `docs/`, `node_modules/`.
- Each mark variant matches its own panel on the board. The two marks (Catalyst Node, Radial Burst) are never merged.
- Text contrast 4.5:1, or 3:1 at 24px and up and for icons and focus rings, in both themes.
- Commit messages end with the attribution lines the session gives the author of that commit.
- Do not write anyone's email address into a file.

## Review Focus

1. **Light theme:** board colors used as text on white (cyan, lime, amber fail 4.5:1). A person expects readable text in light mode. Covered by a test in Task 2.
2. **Favicon at 16px:** the Radial Burst's 16 spokes blur into mush. A person expects a legible tab icon. The board has a "tiny favicon" panel, so a 16/32 px render is checked for distinct spoke count in Task 6.
3. **Landing page on a phone (375px):** a person expects no horizontal scroll and readable swatches. Covered by a test in Task 9.
4. **Download links on the landing page that point at files the allowlist did not copy:** a person expects every link to work. Covered by the build's reference gate test in Task 9.
5. **Theme toggle with storage blocked:** a person expects the toggle to still work for the session and to fall back to `prefers-color-scheme`. Covered by a test in Task 9.

---

### Task 1: Repo bootstrap and text-hygiene gate

**Files:**
- Create: `package.json`, `.gitignore`, `LICENSE` (adapt from ds-ref), `README.md` (stub: title and positioning line), `source/README.md` (board checksum; the image itself stays local), `tests/hygiene.test.mjs`, `tests/_util.mjs`
- Existing: `docs/superpowers/specs/...`, `docs/superpowers/plans/...`

**Interfaces:**
- Produces: `tests/_util.mjs` exports `listAuthoredFiles(root: string): string[]`. It returns every file with extension `.md .html .css .json .mjs .js .txt .jsonc .svg .webmanifest` under root, excluding `node_modules/ dist/ .git/ .superpowers/ source/`, `LICENSE`, and third-party license files `fonts/*.txt`. Also produces `npm test` = `node --test "tests/**/*.test.mjs"`.

- [ ] **Step 1:** The git repo already exists on `main` with a remote; do not re-init. Set `package.json`: name `@wrldinc/design-wrld-ai`, version `0.1.0`, `"type":"module"`, engines node `>=22`. Scripts: `test`, `build` (`node scripts/build_site.mjs`), `tokens` (`node scripts/build_tokens.mjs`), `deploy` (`npm run build && npx wrangler deploy`), `dev`. devDependencies: `wrangler` `4.123.0`. Set `.gitignore`: `node_modules/ dist/ .wrangler/ .DS_Store`.
- [ ] **Step 2: Write the failing tests** in `tests/hygiene.test.mjs`:
  - `no non-ASCII punctuation in authored files`: for each file, assert no match of `/[\u2013\u2014\u2018\u2019\u201C\u201D\u2026]/`. The message names file and line.
  - `never says AI-powered`: assert no `/ai-powered/i`. Excludes `tests/` and `docs/superpowers/`, which have to name the banned term.
  - `board image matches its recorded checksum`: `source/README.md` records the SHA-256 of `WRLD_AI_Mockups.jpg`; when the local image exists its hash must match, and the test skips when it is absent. The image is git-ignored: the repo is public and the spec says the board is never published.
- [ ] **Step 3:** Run `npm test`. Expected: FAIL (source image missing).
- [ ] **Step 4:** Copy the board into `source/`. Write the README stub.
- [ ] **Step 5:** Run `npm test`. Expected: PASS. If the spec itself fails hygiene, fix the spec's punctuation.
- [ ] **Step 6:** Commit `chore: bootstrap Design.WRLD.AI repo`.

### Task 2: Tokens (single source + generated CSS)

**Files:**
- Create: `tokens/tokens.json`, `scripts/build_tokens.mjs`, `tokens/tokens.css` (generated), `tests/tokens.test.mjs`

**Interfaces:**
- Produces: `tokens/tokens.json` in the artifact list shape (spec 5.1 and the artifact SKILL: `{name, version, color:{themes,tokens}, type:{fonts,families,groups}, spacing, radius, shadow, motion}`; every non-type family is `{tokens:[{name,value,usage}]}`). Produces `scripts/build_tokens.mjs` exporting `buildCss(tokens: object): string`; run with `--check`, it exits 1 when `tokens/tokens.css` differs. CSS variables are `--<token name>`, dark values on `:root, [data-theme="dark"]` and light values on `[data-theme="light"]`. Line 1 is `/* WRLD.AI - generated from tokens.json */`.
- Token names later tasks use: palette names from Global Constraints, plus `surface-0` (page), `surface-1` (raised), `surface-2` (sunken/tile), `border`, `ink` (primary text), `ink-muted`, `accent` (alias electric-blue), `focus` (alias cyan), `success` (alias lime), `emphasis` (alias ultraviolet). Spacing, radius, shadow and motion copy WRLD.Design's scale names and values from `ds-ref/tokens/tokens.json` and `tokens.css`.

- [ ] **Step 1: Write the failing tests** in `tests/tokens.test.mjs`:
  - `palette exact`: each of the 7 palette tokens has the exact `dark` value from Global Constraints, case-insensitive.
  - `themes order`: `color.themes.map(t=>t.id)` deep-equals `["dark","light"]`.
  - `list shape and names`: every family except `type` has an array `tokens`. Every name matches `/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/`, names are unique across families, and every token has a non-empty `usage`.
  - `no dropped color values`: no value is a named color, uses `var(`, or uses `color-mix(`. Each alias `{x}` names an existing color token.
  - `text contrast`: for each theme, `ink` and `ink-muted` on `surface-0`, `surface-1` and `surface-2` are >= 4.5. `accent` on `surface-0` is >= 3.0. Use the WCAG relative-luminance formula in `_util.mjs` as `contrast(hexA, hexB): number`.
  - `css in sync`: `buildCss(json)` equals the file on disk.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL (no tokens).
- [ ] **Step 3:** Write `tokens.json`. In the light theme, `ink` is near-black and the palette tokens keep their board values. Any palette color that fails as text on light gets a usage note "not for text on light surfaces" instead of a changed value. Task 5 adds the `mark-*` and `wordmark-*` artwork tokens; do not add them here. Implement `buildCss` and generate `tokens.css`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(tokens): WRLD AI palette, themes and scales`.

### Task 3: Fonts and colors_and_type.css

**Files:**
- Create: `fonts/Barlow-Regular.ttf`, `fonts/Barlow-Medium.ttf`, `fonts/BarlowSemiCondensed-SemiBold.ttf`, `fonts/BarlowSemiCondensed-Bold.ttf`, `fonts/UbuntuMono-Regular.ttf`, `fonts/UbuntuMono-Bold.ttf`, `fonts/OFL.txt`, `fonts/UFL.txt`, `colors_and_type.css`, `tests/fonts.test.mjs`
- Modify: `tokens/tokens.json` (`type` block)

**Interfaces:**
- Consumes: `tokens/tokens.css` variables (Task 2).
- Produces: `colors_and_type.css` (`@font-face` for every file, `@import "./tokens/tokens.css"`, element styles h1-h6, p, code, `.eyebrow`). Font families are exposed as `--font-display`, `--font-body`, `--font-mono`. Type groups are `Display` (all caps, display family), `Text`, `Mono`.

- [ ] **Step 1: Write the failing tests:** `every type.fonts[].file exists`, `every @font-face url in colors_and_type.css resolves to a file`, `type.families has display, body, mono`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Fetch the TTFs from `github.com/google/fonts` (`ofl/barlow`, `ofl/barlowsemicondensed`, `ufl/ubuntumono`) with their license files. Copy the Ubuntu Mono files from ds-ref if the fetch is blocked. Write the `type` block and `colors_and_type.css`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(type): provisional WRLD Gothic and WRLD Mono stand-ins`.

### Task 4: Trace the Catalyst Node from every panel

**Files (cloud work dir, then committed to the repo):**
- Create: `scripts/trace/trace_mark.py`, `scripts/trace/diff_overlay.py`, `scripts/trace/panels.json`, `source/geometry/catalyst-node.<panel>.json` (one per panel), `tests/geometry.test.mjs`

**Interfaces:**
- Produces: `panels.json` maps each panel id to a crop box `[x0,y0,x1,y1]` on the 1360x752 board, its mark type, and its expected colors. Panel ids are `primary`, `onecolor-white-v` (column 2 top, stacked white), `lockup-h`, `lockup-v`, `lockup-h-gradient` (column 2 bottom, blue on dark), `onecolor-white-h`, `onecolor-black-h`, `mono-darkgrey`, `mono-lightgrey`, `app-icon` (the app icon on the board is a Catalyst Node). Starting crop boxes, to refine: `primary` 60,250,290,450; `onecolor-white-v` 415,270,605,430; `lockup-h` 45,482,295,552; `lockup-v` 75,580,265,722; `lockup-h-gradient` 415,545,605,705; `onecolor-white-h` 695,268,1000,345; `onecolor-black-h` 700,374,998,446; `mono-darkgrey` 720,505,975,580; `mono-lightgrey` 720,635,975,708; `app-icon` 1115,265,1260,410. Despite its id, `lockup-h-gradient` is a vertical lockup. Set boxes by inspecting 8x crops, and leave a 4px margin.
- Produces: a geometry JSON for each panel: `{viewBox:512, boardScale, center:{x,y}, core:{r, ringWidth, color}, coreGap, spokeWidth, nodes:[{x,y,r,color}]}` in 512-space. `coreGap` is the radius at which spokes start, since the board leaves a clear gap around the core. `color` is `mark-blue` or `mark-cyan` (the sampled artwork colors), or the mode for one-color panels. `boardScale` is 512-units per board pixel. Also write `source/geometry/catalyst-node.master.json`: large panels (`primary`, `onecolor-white-v`, `lockup-h-gradient`, `app-icon`) averaged after alignment, plus `source/geometry/comparison.json` with each panel's max node deviation from master in board pixels. Panels within 1.0 board px use the master; any that are not keep their own geometry.
- Produces: `trace_mark.py <panel_id>`, which writes the geometry JSON, and `diff_overlay.py <panel_id> <svg>`, which prints `IOU=<float>` and writes `source/geometry/<panel>.overlay.png`.

- [ ] **Step 1: Write the failing tests** in `tests/geometry.test.mjs`: every Catalyst Node geometry file exists for the panels in `panels.json`. Each has `nodes.length` equal to the `expectedNodes` recorded in `panels.json` (from manual count at 8x, for the primary 16). Every node color is `mark-blue` or `mark-cyan` on color panels. `comparison.json` covers every panel. All coordinates are within 0-512.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement tracing. Upscale the crop 8x with Lanczos. Threshold on saturation and value to separate the mark from the `#0F0F0F` ground. Find the satellite nodes with `cv2.HoughCircles` or contour circularity > 0.75. Take the core as the largest blob nearest the centroid. Get the spoke width from the median distance-transform ridge along each center-to-node segment. Classify each node as blue or cyan by hue, and record the median sampled hex of each class, the core and the ring in `source/geometry/colors.json` (use the largest panels; sample node interiors, not edges). Record each panel's counts by eye at 8x in `panels.json` before running, so the test compares detection against human truth.
- [ ] **Step 4:** Run tests. Expected: PASS. Also run `trace_mark.py` in `--preview` mode, which draws the detected circles and spokes on the 8x crop. Look at every preview PNG yourself: each detected node must sit on a board node. (The SVG IoU check happens in Task 5, once the renderer exists.)
- [ ] **Step 5:** Commit `feat(marks): traced Catalyst Node geometry per board panel` (geometry JSON and scripts; board crops and overlay PNGs are git-ignored).

### Task 5: Render marks, wordmark and lockups to SVG

**Files:**
- Create: `scripts/render_marks.mjs`, `assets/logos/svg/*.svg`, `tests/marks.test.mjs`
- Modify: `source/geometry/` (add `radial-burst.<panel>.json` for panels `avatar` (crop 1130,447,1245,562) and `favicon` (crop 1130,607,1245,722), traced with the same `trace_mark.py`. Here `nodes` carry `shape: "circle" | "square"`, and spokes are separate rounded segments with `{x1,y1,x2,y2,color}` so the ring gap is kept.)

**Interfaces:**
- Consumes: geometry JSON (Task 4), palette tokens (Task 2), the display font (Task 3).
- Produces: `render_marks.mjs` exporting `renderMark(geometry, {mode: "color"|"white"|"black"|"darkgrey"|"lightgrey", glow: boolean}): string` and `renderWordmark(mode): string`. The wordmark is "WRLD AI" outlined to paths by Python fontTools (`scripts/trace/outline_wordmark.py`), which writes `source/geometry/wordmark.json` path data that the renderer embeds. Choose the face by measured overlap against the large vertical lockups: test at least Roboto Bold, Roboto Medium, Barlow Bold, Barlow Semi Condensed Bold and Inter Bold from google/fonts, record the scores in `source/geometry/wordmark-candidates.json`, and use the winner with fitted per-axis scale and letter positions. Tracking and scale are matched to the board lockup by overlay IoU >= 0.80.
- File names (all under `assets/logos/svg/`): `catalyst-node-{color,white,black,darkgrey,lightgrey}.svg`, `wordmark-{gradient,white,black,darkgrey,lightgrey}.svg`, `lockup-horizontal-{color,white,black,darkgrey,lightgrey}.svg`, `lockup-vertical-color.svg`, `lockup-vertical-white.svg` (from `onecolor-white-v`), `lockup-vertical-gradient.svg` (from `lockup-h-gradient`), `radial-burst-{white,color}.svg`, `app-icon.svg`, `social-avatar.svg`, `favicon.svg`. Each variant uses the geometry Task 4 assigned to its panel (master, or its own). Lockup layout (mark size, gap, baseline) is measured per panel. `app-icon.svg` is the Catalyst Node on the tile with border and outer glow; `social-avatar.svg` and `favicon.svg` are the Radial Burst. Variants with no panel of their own (for example the black Catalyst Node alone) reuse the geometry of the board panel showing that mode (`onecolor-black-h`).
- Mode colors: white `#FFFFFF`, black `#0F0F0F`, darkgrey from `mono-darkgrey`'s sampled value, lightgrey from `mono-lightgrey`'s, each recorded as tokens `mono-darkgrey` and `mono-lightgrey` in `tokens.json`. Every other sampled artwork color also becomes a token: `mark-blue`, `mark-cyan`, `mark-core`, `mark-core-ring`, `mark-tile-start`, `mark-tile-end`, `mark-tile-border`, `mark-glow`, `mark-disc`, `burst-*` as needed, and the gradient stops `wordmark-h-*` and `wordmark-v-*`. Lockup-v and lockup-h-gradient gradients differ on the board, so give each its own stops. One value per theme-independent token: same hex in both themes, usage note `Artwork only`. Regenerate `tokens.css`.

- [ ] **Step 1: Write the failing tests** in `tests/marks.test.mjs`: every file in the list exists. Each SVG has a `viewBox`, no `<image>` or `<script>` element, and no fill, stroke or stop color that is not a value in `tokens.json`. `catalyst-node-color.svg` contains exactly 16 satellite node elements (`data-role="node"`) and one `data-role="core"`. The `radial-burst-*` files contain 16 `data-role="spoke"` elements, and the terminal shapes alternate as in their panel geometry. Only `catalyst-node-color` and `app-icon` may contain a `<filter>` (the only panels with a visible glow).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the renderers and generate all SVGs.
- [ ] **Step 4:** Run tests. Expected: PASS. Run `diff_overlay.py` for every panel-backed SVG. Expected: IoU >= 0.85 for marks and >= 0.80 for the wordmark and lockups. Write the side-by-side sheet (board crop at 8x next to the rendered SVG at the same scale, one row per panel) to `/mnt/user-data/outputs/logo-comparison.png`. The controller sends it to Ridge and stops there for his sign-off.
- [ ] **Step 5:** Commit `feat(marks): Catalyst Node, Radial Burst, wordmark and lockups as SVG`.

### Task 6: PNG exports and favicon set

**Files:**
- Create: `scripts/export_pngs.py` (cloud only), `assets/logos/png/<name>-{512,1024,2048}.png`, `assets/logos/favicons/{favicon.ico,favicon-16x16.png,favicon-32x32.png,favicon-48x48.png,apple-touch-icon.png,android-chrome-192x192.png,android-chrome-512x512.png,site.webmanifest}`, `tests/exports.test.mjs`

**Interfaces:**
- Consumes: the SVGs from Task 5. Favicons come from `favicon.svg`, and the apple and android icons from the app icon's tile only: `app-icon.svg` has a wide outer glow around a tile that fills about 59% of a non-square canvas, so add `assets/logos/svg/app-icon-tile.svg` (same tile and mark, square viewBox at the tile's outer edge, no outer glow) through `render_marks.mjs` and its tests. Apple and Android icons must be opaque and full-bleed: the ground outside the tile's rounded corners is `#0F0F0F`.

- [ ] **Step 1: Write the failing tests:** every SVG has its three PNGs, checked by reading PNG IHDR width and height. The number in the file name is the longest side. Every favicon file exists. `site.webmanifest` parses as JSON, with `name` `WRLD.AI Design`, `theme_color` `#0F0F0F` and `background_color` `#0F0F0F`, and icon paths that resolve.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Render with resvg-py. Build the `.ico` from 16, 32 and 48 with Pillow. Do the Review Focus 2 check: at 32px, count distinct spoke runs on a circle of radius 0.38w. Expected 16. If the 16px render fails, record it in `assets/logos/README.md` as a known limit, because the board's own favicon panel is the source.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(marks): PNG exports and favicon set`.

### Task 7: Brand book and agent entry points

**Files:**
- Create: `README.md` (full brand book), `brand/wrld-ai.md` (rewritten brief), `brand/CLAUDE.md` (adapt from ds-ref with the WRLD.AI row updated to "Managed AI Service Provider"; leave out tax or registration numbers, email addresses and phone numbers), `CLAUDE.md`, `SKILL.md`, `assets/logos/README.md`, `docs/CHANGELOG.md`, `tests/docs.test.mjs`

**Interfaces:**
- README sections, exact headings in order: `Positioning`, `Voice`, `Color`, `Typography`, `Marks`, `Clear space and minimum size`, `Iconography`, `Components`, `Using this system`, `Changes from WRLD.Design`. `Changes from WRLD.Design` must list: the palette additions (ultraviolet, lime), dark-first with `#0F0F0F`, the node mark replacing the old "no neural network diagrams" rule, the provisional fonts, and the new positioning.

- [ ] **Step 1: Write the failing tests:** each README heading is present in order. Every token name cited in backticks in the README exists in `tokens.json`. Every `assets/` path cited exists. `brand/wrld-ai.md` contains the exact positioning line and does not contain "Avoid ... neural network diagrams".
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Write the docs. Voice and claims rules carry over from `ds-ref/brand/wrld-ai.md` (approved and forbidden claims, "how we'd start" path), adapted to the managed-service positioning. Minimum sizes: Catalyst Node 24px, horizontal lockup 120px wide. Clear space is the core ring's outer diameter.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `docs: WRLD AI brand book and briefs`.

### Task 8: Starter components

**Files:**
- Create: `components/components.css`, `components/<Comp>/README.md` and `components/<Comp>/preview.html` for `Button`, `Badge`, `Card`, `StatTile`, `Eyebrow`, `TopBar`, plus `tests/components.test.mjs`

**Interfaces:**
- Consumes: `colors_and_type.css` and the tokens.
- Produces: class API `.wai-btn` (`--primary|--secondary|--ghost`), `.wai-badge`, `.wai-card`, `.wai-stat` (`.wai-stat__delta--up` uses `success-ink`), `.wai-eyebrow` (mono, uppercase), `.wai-topbar` (contains `lockup-horizontal-color.svg` on dark and `lockup-horizontal-black.svg` on light, switched by theme). Line 1 of each preview: `<!-- @dsCard group="<Actions|Content|Data|Navigation>" height=<px> -->`. Previews load `../../colors_and_type.css` and `../components.css`.

- [ ] **Step 1: Write the failing tests:** every component has both files with line 1 in `@dsCard` form. `components.css` uses no hex literals (tokens only, matched by `/#[0-9a-f]{3,8}\b/i`). Every class named in a README exists in `components.css`. Focus styles use `var(--focus)`. The primary button label is `near-black` on `electric-blue` (4.81:1; white is only 3.98:1), and links use `accent-ink`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the components.
- [ ] **Step 4:** Run tests, then screenshot every preview in both themes with Playwright at deviceScaleFactor 1 and inspect the shots. Expected: PASS, and nothing clipped.
- [ ] **Step 5:** Commit `feat(components): starter set`.

### Task 9: Landing page and allowlist build

**Files:**
- Create: `deploy/index.html`, `deploy/site.css`, `deploy/site.js`, `deploy/404.html`, `deploy/_headers`, `deploy/robots.txt`, `deploy/llms.txt`, `scripts/build_site.mjs`, `tests/site.test.mjs`

**Interfaces:**
- Consumes: everything above.
- Produces: `build_site.mjs`, adapted from ds-ref, with `PUBLISH = ["tokens","fonts","assets","components","colors_and_type.css","README.md","brand"]` plus the `deploy/` overlay. It exits non-zero on any unresolved `href`, `src`, `url()` or `@import` in a published file. It exports `build(): {files: string[]}` for tests.
- `_headers`: adapt from ds-ref, keeping its disjoint Cache-Control invariant. `/tokens/*` and `/assets/*` get `Access-Control-Allow-Origin: *`, and `/fonts/*` is immutable for 1 year.
- Page sections, ids in order: `hero`, `logo`, `color`, `type`, `tokens`, `components`, `voice`, `resources`. Hero shows `lockup-horizontal-color.svg` and the exact positioning line. "Similar to wrld.design" means its current site: read `ds-ref/deploy/index.html`, `ds-ref/kits/2027`, `ds-ref/partials` and `ds-ref/docs/DESIGN_CRITIQUE_2027.md` first.
- `site.js` theme toggle: it reads `prefers-color-scheme`, and wraps `localStorage` get and set in try/catch so the toggle works in memory when storage throws. It sets `data-theme` on `<html>`.

- [ ] **Step 1: Write the failing tests** in `tests/site.test.mjs`:
  - `build succeeds and every reference resolves` (call `build()`).
  - `no leaks`: none of the Global Constraints paths are under `dist/`.
  - `sections present in order` in `dist/index.html`, and the exact positioning line is present.
  - `every download link in #logo points to a file in dist` (Review Focus 4).
  - `theme toggle survives blocked storage`: load `site.js` in `node:vm` with a `localStorage` whose methods throw and a stub `document.documentElement`. Calling `toggleTheme()` twice flips `data-theme` dark -> light -> dark (Review Focus 5).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the page and the build. Copy is professional and client-facing, ASCII only.
- [ ] **Step 4:** Run tests. Expected: PASS. Then run `npx wrangler dev` (or serve `dist/`) and use Playwright at 375x812 and 1440x900 in both themes. Assert `document.documentElement.scrollWidth <= innerWidth` at 375 (Review Focus 3), and look at the screenshots.
- [ ] **Step 5:** Commit `feat(site): design.wrld.ai landing page and allowlist build`.

### Task 10: Cloudflare Worker and first deploy

**Files:**
- Create: `wrangler.jsonc`, `docs/CLOUDFLARE_DEPLOY.md`, `.github/workflows/validate.yml`

**Interfaces:**
- `wrangler.jsonc`: `name` `wrldaidesign`, `compatibility_date` `2026-12-01`, `assets` `{directory:"./dist", html_handling:"auto-trailing-slash", not_found_handling:"404-page"}`, `routes` `[{pattern:"design.wrld.ai", custom_domain:true}]`, and a header comment adapted from ds-ref explaining why the name must never change.
- `validate.yml`: Node 22, `npm test`, `node scripts/build_site.mjs`, on push and PR to `main`.
- `CLOUDFLARE_DEPLOY.md`: adapted from ds-ref, covering the account and the `wrld.ai` zone, the Workers Builds dashboard fields (build `npm run build`, deploy `npx wrangler deploy`, root `/`), and a mermaid diagram repo -> Builds -> Worker -> design.wrld.ai.

- [ ] **Step 1:** Write the config and docs. Run `npx wrangler deploy --dry-run` in the cloud workspace on a fresh clone of `main` (deploy needs the proxied Cloudflare credentials, which exist only there). Expected: the assets upload list contains no forbidden path.
- [ ] **Step 2:** Run `npx wrangler deploy`. Expected: success, with `design.wrld.ai` listed as a custom domain.
- [ ] **Step 3: Verify live:** `curl -sI https://design.wrld.ai/` returns 200. `/.git/config`, `/wrangler.jsonc` and `/source/WRLD_AI_Mockups.jpg` each return 404. `/tokens/tokens.json` has `access-control-allow-origin: *`. Cache-Control on `/tokens/tokens.json` appears once (not comma-doubled).
- [ ] **Step 4:** Commit `ci: Worker config, deploy runbook, validate workflow`. Tell Ridge it is ready for the Workers Builds connection in the dashboard.

### Task 11: Design System artifact sync

**Files (artifact `bd21a404-7691-49a5-9b54-88a8f68e7946`, staged at `/home/claude/wrldai-work/artifact/project/`):**
- `project/tokens.json`, `project/tokens.css` (line 1 `/* WRLD.AI - generated from tokens.json */`), `project/README.md`, `project/fonts/*`, `project/components/<Comp>/{README.md,preview.html}`, `project/components/bundle.css` (= components.css), `project/components/Cover/preview.html`, and `project/design-system.json` (last).
- Uploads: every PNG and SVG under `assets/logos/` as artifact assets, grouped `Logos`, `Lockups`, `Icons`.

**Interfaces:**
- Consumes: repo files at the pushed commit.
- Index: the `design-system.json` shape from the artifact SKILL: `v:3`, `layout:"files"`, `createdOnFiles` at now, `title:"WRLD.AI"`, `namespace:"WRLDAI"`, `libraries:[]`, `groups`, and `assetGroups` with a record per upload `{name, blob, size, type}`, plus `lastChange` `{by:"Ridgeway Lawrence", via:"Claude (Cowork)", ...}`.

- [ ] **Step 1:** Read the type's `artifact-type/reference/format.md` and `cover.md` via describe_type. Adjust the file shapes to match if they differ from the above.
- [ ] **Step 2:** Upload the assets (upload_asset) and collect the blob ids.
- [ ] **Step 3:** Publish the files with publish_files (mode `patch`). The index goes in the last call, after re-reading it.
- [ ] **Step 4: Verify:** list_files shows every path. Open the artifact page with the artifact-emulator skill and confirm the tokens, the README, the six component cards, the cover and the logo tiles render, with no empty families.

### Task 12: GitHub issues, Craft, close-out

**Files:**
- Modify: `docs/CHANGELOG.md` (`0.1.0`, dated 2026-12-14)

- [ ] **Step 1:** Open issues on `WRLDInc/Design.WRLD.AI` (REST, from the cloud if the repo is attached, otherwise ask Ridge to attach it): "Replace provisional typefaces with final WRLD Gothic / WRLD Mono" and "Connect Workers Builds for design.wrld.ai" (dashboard checklist from the runbook). Tag @Ridgelawrence and @cowboyspice.
- [ ] **Step 2:** In Craft, create "WRLD.AI Design System - Brand Guide" in the folder holding doc `1ffaf506-3205-0c65-46e5-c5bba72d27d1`, styled like that guide. Include the palette, marks (images from design.wrld.ai URLs), the type stand-ins, a mermaid deploy diagram and links. Add a short "WRLD AI" cross-link section to the flagship guide.
- [ ] **Step 3:** Run `npm test` and `npm run build` one last time. Expected: all PASS. Commit `docs: changelog 0.1.0` and push.
