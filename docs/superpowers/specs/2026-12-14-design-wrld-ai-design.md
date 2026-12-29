# Design.WRLD.AI - WRLD AI Design System + design.wrld.ai

Date: 2026-12-14
Owner: Ridgeway Lawrence (@Ridgelawrence)
Status: Approved by Ridge 2026-12-14. Amended 2026-12-29 (section 7).

## 1. Intent and the why

WRLD AI is being repositioned as a **Managed AI Service Provider** ("Managed Intelligence. Measurable Efficiency."). A brand exploration board (`WRLD_AI_Mockups.jpg`, 1360x752) defines a new identity: the Catalyst Node mark, a seven-color palette, and two typefaces. WRLD AI needs its own design system, built from that board, so every WRLD AI deliverable (site, decks, client docs, app UI) looks consistent, and so it is published at **design.wrld.ai** the same way the flagship system is published at wrld.design.

Source precedence:

1. **The brand board** wins wherever it says anything (marks, colors, type, positioning).
2. **WRLD.Design** (`github.com/WRLDInc/DesignSystem`) fills every gap: voice and content rules, monochrome scale, spacing, radii, shadows, motion, component patterns, deploy pattern, repo conventions.
3. Where the two conflict, the board wins and the conflict is recorded in the README "Changes from WRLD.Design" section.

## 2. Goals, non-goals, anti-goals

Goals
- One WRLD AI design system living in three synced places: the Claude Design System artifact (`bd21a404-7691-49a5-9b54-88a8f68e7946`, already created and empty, so the first write creates its index), the local repo `~/repos/WRLDInc/Design.WRLD.AI`, and GitHub `WRLDInc/Design.WRLD.AI`.
- Logos recreated **exactly** as shown on the board, as clean, scalable SVG (plus PNG exports).
- A design landing page at design.wrld.ai, similar in structure and feel to wrld.design, deployed as a Cloudflare Workers assets-only Worker.

Non-goals
- Not a full component library port of WRLD.Design (its React registry, email templates, signatures, Syncro templates are not copied).
- Not the WRLD AI marketing site (wrld.ai). This is the design reference site.
- No search agent / MCP Worker (WRLD.Design's `agents/wrld-search-agent`) in v1.

Anti-goals (failure even if it "works")
- A mark that is "inspired by" the board instead of matching it (wrong node count, positions, colors, spoke style).
- Merging the two board marks into one.
- Any publish that exposes `.git`, `wrangler.jsonc`, scripts or raw uploads (the WRLD.Design allowlist exists to prevent exactly this).
- "AI-powered" anywhere (brand rule: "AI-assisted"). Sci-fi tropes beyond what the board itself shows (no glowing brains, no blue-purple gradient washes as decoration).
- Non-ASCII punctuation in authored copy (no em/en dashes, curly quotes, ellipsis characters).

## 3. Constraints

- Cloudflare account: WRLD Inc. (same account as wrld.design). The `wrld.ai` zone is confirmed **active** on that account; design.wrld.ai is attached as a Workers Custom Domain via the `routes` block in `wrangler.jsonc`.
- Deploy (builder's call, override if wanted): v1 goes live with a direct `wrangler deploy` using the session's Cloudflare credentials, so design.wrld.ai is live at the end of v1. Connecting Workers Builds (Git integration) for auto-deploys is a dashboard step Ridge does afterward, following the runbook in `docs/CLOUDFLARE_DEPLOY.md`; the Worker name is already fixed in config, so the order is safe.
- WRLD.Design is public (`WRLDInc/DesignSystem`); its `build_site.mjs`, `_headers`, token scales, voice rules and validate workflow are read and adapted directly, not reconstructed.
- Where the work runs (builder's call): repo files are written straight into the connected local folder on Ridge's Mac. Image work (upscaling, contour detection, SVG overlay diffs, PNG/favicon export) runs in the cloud workspace, where the tooling is, and results are copied into the folder. Git commits happen in the local folder.
- Deploy pattern copied from WRLD.Design: assets-only Worker (no `main`), `assets.directory: ./dist`, `npm run build` -> zero-dependency `scripts/build_site.mjs` copying an explicit allowlist into `dist/` and failing on any broken internal reference. Static headers via `deploy/_headers`.
- Worker name: `wrldaidesign` (set before connecting Workers Builds; never renamed after).
- GitHub: `WRLDInc/Design.WRLD.AI` exists (public, `main`). Commits are pushed from Ridge's Mac, where `gh` is signed in.
- Local folder `~/repos/WRLDInc/Design.WRLD.AI` is empty and connected to this session; work is written there directly.
- Design System artifact format: files under `project/` (`design-system.json` index written last, `tokens.json` in list shape, `README.md`, `components/<Comp>/...`, `assets/<Group>/...` uploaded as assets, `fonts/...`). The repo mirrors the same content so one source feeds both.
- Fonts are not provided. "WRLD Gothic Bold" and "WRLD Mono" are board labels, not real files.

## 4. Approaches considered

| | Approach | Pros | Cons |
|---|---|---|---|
| **A (chosen)** | Mirror WRLD.Design: static files + zero-dep allowlist build -> assets-only Worker | Same proven pipeline and leak-proof gate as wrld.design; no billable requests; no toolchain | Static CORS only; landing page hand-authored HTML |
| B | Astro static site on Workers Static Assets | Component authoring, room to grow docs | Adds deps and build toolchain; diverges from wrld.design |
| C | Worker script (Hono) with landing + live endpoints | Dynamic headers, per-origin CORS, API surface | Billable per request; overkill for a reference site |

Ridge picked **A**.

## 5. Decided parts of the how

### 5.1 Brand foundations (from the board)

Positioning line: **"Managed Intelligence. Measurable Efficiency."** Descriptor: "WRLD AI - Managed AI Service Provider".

Color palette (board swatches; values as read, locked unless Ridge corrects):

| Token | Name | Value |
|---|---|---|
| `electric-blue` | Electric Blue | `#007FEE` |
| `cyan` | Cyan | `#00ADEE` |
| `warm-amber` | Restrained Warm Amber | `#EE9300` |
| `ultraviolet` | Ultraviolet | `#6C5CFF` |
| `optimization-lime` | Optimization Lime | `#9BE564` |
| `white` | White | `#FFFFFF` |
| `near-black` | Dark Near-Black | `#0F0F0F` |

Dark is the primary theme (the board is dark-first); light is the second theme. The monochrome scale and semantic surfaces come from WRLD.Design and are re-pointed so the dark page ground is `#0F0F0F`.

Color roles (proposal, board-consistent): Electric Blue = primary action and primary mark color; Cyan = signal/focus and secondary mark color; Ultraviolet = the "catalyst" core, used sparingly as an emphasis accent; Lime = optimization/success/metrics; Amber = restrained, upgrade/commercial moments only (carries over WRLD.Design rule). All text pairs meet 4.5:1 in both themes; failing pairs get flagged, not silently changed.

Typography (provisional stand-ins, labeled as such everywhere until real files exist):
- **WRLD Gothic Bold** (display, all-caps on the board) -> **Barlow Semi Condensed** Bold/SemiBold (OFL), shipped as font files.
- **WRLD Mono** (technical labels) -> **Ubuntu Mono** Regular/Bold (already in WRLD.Design), shipped as font files.
- Body/UI text -> **Barlow** Regular/Medium (same family as display for cohesion). Final pairing confirmed by eye against the board during build; swap is a one-line token change.

### 5.2 Marks (recreated exactly)

The board shows two distinct marks; both are recreated, never merged:

1. **Catalyst Node** (primary mark; horizontal and vertical lockups). Asymmetric starburst: 16 satellite nodes on straight spokes of varying length from a center core. Nodes and spokes in Electric Blue and Cyan; core is an Ultraviolet ring with a Cyan center and soft outer glow.
2. **Radial Burst** (app icon, social avatar, tiny favicon). Symmetric: 16 evenly spaced spokes around an open center ring; spoke tips alternate square and circular terminals. Avatar version colored Lime / Ultraviolet / Cyan on a dark grey disc; favicon and app icon versions white (and colored) inside a rounded-square tile.

Fidelity rule (Ridge: "recreate EXACTLY as presented"): **each variant matches its own panel on the board.** Where panels differ (spoke count, node placement, terminal shapes), each gets its own traced geometry; nothing is normalized into one master unless the board panels actually match. Counts given above are from the primary panels and are re-verified per panel during tracing.

Method: crop each mark from the board, upscale (Lanczos 8x), detect node centers, radii, stroke widths and angles programmatically (blob/contour detection), then hand-author SVG with exact geometry on a normalized grid (e.g. 512 viewBox). Colors snapped to palette tokens. Glow done with an SVG filter in the full-color version only. Each SVG is overlaid on the upscaled crop at 50% for a visual diff before acceptance.

Asset set (each SVG + PNG at 512/1024/2048):
- `catalyst-node` full color, white, black, dark grey, light grey
- `wordmark` "WRLD AI" (from the display face, outlined to paths) in gradient-blue (as board lockups: Electric Blue -> Cyan -> Ultraviolet left to right), white, black, dark grey, light grey
- Lockups: horizontal and vertical, each in full color, white, black, dark grey, light grey
- `radial-burst` white, full color (Lime/UV/Cyan)
- App icon (rounded square, dark tile, glow), social avatar (circle), favicon set (16 to 512, `.ico`, apple-touch, webmanifest)

The wordmark gradient is read from the board's lockups and recorded as a token.

### 5.3 Repo layout (mirrors WRLD.Design where it applies)

```
Design.WRLD.AI/
  README.md            brand book (same content as project/README.md)
  CLAUDE.md, SKILL.md  agent-readable entry points
  brand/               wrld-ai.md (rewritten brief), CLAUDE.md (federation rules, carried over)
  tokens/              tokens.json (artifact list shape), tokens.css (generated)
  colors_and_type.css  drop-in foundation (fonts + vars + element styles)
  fonts/               Barlow, Barlow Semi Condensed, Ubuntu Mono
  assets/logos/        all marks, lockups, favicons
  source/              WRLD_AI_Mockups.jpg (reference only, never published)
  components/          a small starter set (see 5.5)
  deploy/              index.html (landing), 404.html, _headers, robots.txt, llms.txt
  scripts/             build_site.mjs (allowlist), build_tokens.mjs, export_pngs (dev only)
  docs/                CLOUDFLARE_DEPLOY.md, CHANGELOG.md, superpowers/specs/
  wrangler.jsonc, package.json, .gitignore, .github/workflows/validate.yml
```

### 5.4 Landing page (design.wrld.ai)

Structure follows wrld.design: hero with mark + positioning line, then sections for Logo (all variants, download links), Color (swatches with hex/role/contrast), Typography (specimens), Tokens (download tokens.json/tokens.css), Components (live previews), Voice (do/don't), and Resources (llms.txt, repo link). Dark-first with a light toggle. Copy is professional (client-facing rules apply).

### 5.5 Components (starter set)

Button (primary/secondary/ghost), Badge/Tag (mono technical label), Card, Stat/Metric tile (Lime for positive deltas), Eyebrow label, Top bar with lockup. Each gets `README.md` + `preview.html` in the artifact; same HTML/CSS in the repo. No React bundle in v1.

### 5.6 Sync and documentation

- Repo is the source of truth; the artifact is written from the same files.
- Craft (builder's call): a new doc "WRLD AI Design System - Brand Guide" in the same folder as the existing "WRLD Design System - Brand Guide" (doc `1ffaf506-3205-0c65-46e5-c5bba72d27d1`), styled like it, with palette, marks, mermaid deploy diagram and runbook; plus a short cross-link section added to the flagship guide pointing to design.wrld.ai.
- GitHub: after first push, open an issue for "real typefaces (replace provisional stand-ins)" and one for "wrld.ai zone + custom domain verification".

## 6. Left to the builder

- Exact token names for spacing/radius/shadow/motion (carry WRLD.Design's scale).
- Landing page layout details and section order within the structure above.
- PNG export tool (resvg/sharp/Playwright) and favicon generation tool.
- Contrast fixes for derived (non-board) tokens.
- Wordmark letterform: outline from the chosen stand-in face, tuned to match the board's width and weight.

## 7. Amendments (2026-12-29, from an 8x re-read of the board)

These replace the matching statements above.

1. **App icon is the Catalyst Node**, in a rounded dark tile with an ultraviolet outer glow. Only the social avatar and the tiny favicon use the Radial Burst.
2. **Mark colors are sampled, not snapped.** The marks on the board use their own turquoise and blue, visibly different from the Cyan and Electric Blue swatches. "Recreate EXACTLY as presented" wins over palette snapping, so sampled artwork colors become `mark-*` tokens. UI colors still use the swatch palette.
3. **Each lockup has its own gradient.** Horizontal: blue WRLD, turquoise A, ultraviolet I. Vertical lockups: blue to turquoise.
4. **Wordmark letterforms are matched to the board**, by overlap against candidate open-licensed faces (Roboto Bold is the leading candidate), not assumed to be the display stand-in.
5. **Geometry.** Panels are measured one by one. Where a small panel agrees with a large one within one board pixel, the large panel's geometry is used, because the difference is JPG blur.
6. **Name in prose is `WRLD.AI`** (WRLD sub-brand casing). The wordmark artwork stays `WRLD AI`, as drawn.
