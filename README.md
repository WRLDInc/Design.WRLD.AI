# WRLD.AI Design System

**Managed Intelligence. Measurable Efficiency.**

WRLD.AI - Managed AI Service Provider

These are the rules for anything built for WRLD.AI: sites, decks, client documents, app screens and social images. They are written for designers, developers and AI agents, and this page stands on its own.

The short version:

- Dark first. The page ground is `#0F0F0F`. Light is the second theme.
- Use role tokens (`accent`, `ink`, `surface-1`), not hex values.
- The Catalyst Node is the logo. The Radial Burst is for the social avatar and the favicon only.
- Use logo files as they are. Never redraw, recolor or retype them.
- Write `WRLD.AI` in text. Say "AI-assisted".
- Never invent a claim, a number or a customer.

## Positioning

**Line:** Managed Intelligence. Measurable Efficiency.

**Descriptor:** WRLD.AI - Managed AI Service Provider

**What it is.** WRLD plans, builds, runs and looks after AI-assisted agents and automations for small and mid-size businesses.

**Who it is for.** Owners, operators and department leads whose days are full of repeat work: status updates, ticket summaries, moving data from one tool to another.

**What sets it apart.** Each client gets agents set up for how their business works, and WRLD stays on after launch. That is the "managed" in the line.

Use the line exactly as written, with both periods and both capitals. Do not add a percentage to it. "Measurable" describes how we work. It is not a result to quote.

**The name.** In text, titles and metadata it is always `WRLD.AI`, with the dot. Other WRLD brands follow the same pattern: WRLD.Tech, WRLD.Host, WRLD.Design. Use lowercase only in a real URL, such as <https://design.wrld.ai>. The logo artwork reads WRLD AI, without the dot. That is how it is drawn, so do not "fix" it and do not copy it into text.

## Voice

Confident, direct and warm. Write like someone who does the work and can explain it to a person who does not. Make AI sound useful, not magical.

- Say "we" for WRLD and "you" for the client.
- Use the active voice and short sentences. Contractions are fine.
- Name the task, the tool and who checks the result.
- Define a technical term the first time a client sees it.
- Use sentence case for headings, buttons and labels. The stylesheet sets headings in capitals, so type them in sentence case.
- Use plain ASCII punctuation: hyphens, straight quotes and three periods. No emoji.
- Say "AI-assisted" for anything that uses AI.

| Write | Not |
| --- | --- |
| "The agent drafts your client status updates from Outlook. You review and send." | "Revolutionary AI that 10x's your team overnight." |
| "A weekly summary of your Teams channel, ready to read." | "Unlock the power of intelligent automation." |
| "We scope the agent with you, run a pilot, then move it to production." | "Go fully autonomous in days." |
| "Start a conversation" | "Buy now" |

### What we can say

These claims are approved. Use them as written.

- "Agents built on OpenAI and Microsoft Copilot platforms."
- "Tuned on a client-by-client basis by the WRLD team."
- "Automates repetitive tasks and surfaces insights from your data."
- "Integrates with Microsoft 365 and the Power Platform."

### What needs sign-off

Ridgeway Lawrence (@Ridgelawrence on GitHub) signs these off before they are published:

- A specific model name or version.
- A vendor, platform or integration that is not covered by the approved claims.
- Response times, uptime, coverage hours or prices.
- A named customer, a customer quote or a customer result. The customer has to agree as well.

### What we never say

- That an agent makes decisions fully on its own, or that no human is in the loop.
- "AGI" or "sentient".
- A productivity percentage without a case study that can be cited.
- "Revolutionary", "game-changing" or "10x".
- That WRLD.AI replaces the client's team.

Copy that sells or explains an agent also needs three things: a concrete example workflow, a plain statement of where client data goes, who sees it and what is logged, and how we'd start (discovery call, agent scoping, pilot, production). If you do not know the data facts, ask. Do not fill them in.

## Color

Seven brand colors. The ratios are WCAG contrast against `near-black` and `white`.

| Token | Value | Name and job | On near-black | On white |
| --- | --- | --- | --- | --- |
| `electric-blue` | `#007FEE` | Electric Blue. Primary action. | 4.81:1 | 3.98:1 |
| `cyan` | `#00ADEE` | Cyan. Signal, and focus on dark. | 7.50:1 | 2.56:1 |
| `warm-amber` | `#EE9300` | Restrained Warm Amber. Upgrade and commercial moments only. | 8.04:1 | 2.38:1 |
| `ultraviolet` | `#6C5CFF` | Ultraviolet. Emphasis, used sparingly. | 4.21:1 | 4.55:1 |
| `optimization-lime` | `#9BE564` | Optimization Lime. Success and metrics. | 12.58:1 | 1.52:1 |
| `white` | `#FFFFFF` | White. | 19.17:1 | 1.00:1 |
| `near-black` | `#0F0F0F` | Dark Near-Black. Dark page ground, light-theme text. | 1.00:1 | 19.17:1 |

The bar is 4.5:1 for text, and 3:1 for text at 24px and up, icons and focus rings.

**Build with roles, not brand names.** A role changes with the theme, so one stylesheet works on both.

| Role | Dark | Light | Use it for |
| --- | --- | --- | --- |
| `surface-0` | `#0F0F0F` | `#FFFFFF` | Page background |
| `surface-1` | `#18181B` | `#FAFAFA` | Cards, top bar |
| `surface-2` | `#27272A` | `#F4F4F5` | Inset tiles, code blocks |
| `border` | `#3F3F46` | `#E4E4E7` | Dividers and card edges. Too faint to be the only sign of a control |
| `ink` | `#FAFAFA` | `#0F0F0F` | Main text |
| `ink-muted` | `#A1A1AA` | `#52525B` | Secondary text |
| `accent` | `#007FEE` | `#007FEE` | Primary button fill |
| `accent-ink` | `#3399F5` | `#0066C0` | Links and any blue text |
| `focus` | `#00ADEE` | `#007FEE` | Focus rings |
| `success` | `#9BE564` | `#9BE564` | Success fills, and success icons on dark |
| `success-ink` | `#9BE564` | `#3A7415` | Positive figures, success text, and success icons on light |
| `emphasis` | `#6C5CFF` | `#6C5CFF` | Sparing emphasis: large text or an icon |

`ink`, `ink-muted`, `accent-ink` and `success-ink` pass 4.5:1 on all three surfaces in both themes.

Rules that catch people out:

- **Button labels.** The label on an `accent` fill is `near-black` (4.81:1). White on Electric Blue is 3.98:1 and fails.
- **Blue text.** Use `accent-ink`, not `accent`.
- **Light theme.** Cyan, amber and lime all fall below 3:1 on white. Do not use them there for text or icons.
- **Amber has no role token on purpose.** Use `warm-amber` directly, with a `near-black` label, for an upgrade or a purchase. Nowhere else.
- **No gradients as decoration.** Gradients live inside the logo artwork.
- **Never rely on color alone.** Pair it with a word or an icon.

**Artwork colors.** Tokens that start with `mark-*`, `burst-*`, `wordmark-*` and `mono-*`, plus `favicon-tile` and `favicon-tile-border`, are the paints inside the logo files. They look close to the palette but are not the same values. Never use them in an interface.

## Typography

All three faces are **provisional**. The brand calls for WRLD Gothic Bold and WRLD Mono, and those files do not exist yet. When they arrive, the family names change in the tokens and your CSS stays the same.

| Job | Face today (provisional) | Weights | CSS |
| --- | --- | --- | --- |
| Headings | Barlow Semi Condensed, for WRLD Gothic Bold | 600, 700 | `var(--font-display)` |
| Body and interface | Barlow | 400, 500 | `var(--font-body)` |
| Code and technical labels | Ubuntu Mono, for WRLD Mono | 400, 700 | `var(--font-mono)` |

| Style | Token name | Size | Line height | Weight |
| --- | --- | --- | --- | --- |
| Heading 1 | `heading-1` | 3rem | 1.05 | 700 |
| Heading 2 | `heading-2` | 2.25rem | 1.1 | 700 |
| Heading 3 | `heading-3` | 1.75rem | 1.15 | 600 |
| Heading 4 | `heading-4` | 1.375rem | 1.2 | 600 |
| Heading 5 | `heading-5` | 1.125rem | 1.25 | 600 |
| Heading 6 | `heading-6` | 1rem | 1.3 | 600 |
| Body large | `body-large` | 1.125rem | 1.6 | 400 |
| Body | `body` | 1rem | 1.6 | 400 |
| Body small | `body-small` | 0.875rem | 1.5 | 400 |
| Code | `code` | 0.9375rem | 1.5 | 400 |
| Eyebrow | `eyebrow` | 0.8125rem | 1.4 | 700 |

- Headings are set in capitals by the stylesheet. Body text and buttons are not.
- An eyebrow is the short mono label above a heading. It is in capitals, tracked at 0.12em, in `ink-muted`.
- Bold body text is Barlow 500. No heavier Barlow is shipped, and a browser would fake one.
- Never set the logo in type. The wordmark is a drawing. Its letterforms are outlined from Roboto (SIL Open Font License 1.1), not from any face above.

## Marks

There are two marks. They do different jobs and are never merged, swapped or placed side by side as one logo.

**Catalyst Node** is the primary mark. Sixteen nodes sit on straight spokes of different lengths around one core. The uneven spokes are the design. Do not even them out, straighten the angles or balance the nodes.

**Radial Burst** has sixteen spokes around an open ring, ending in alternating squares and circles. It is for the social avatar and the favicon, and nothing else. Use it as drawn too: do not re-space the spokes or make the ends match.

Pick the file by where it goes:

| Where | File |
| --- | --- |
| Header, deck or document on a near-black ground | `assets/logos/svg/lockup-horizontal-color.svg` |
| Header, deck or document on a light ground | `assets/logos/svg/lockup-horizontal-black.svg` |
| Tall or centered space on near-black | `assets/logos/svg/lockup-vertical-color.svg` |
| One color on a dark ground | `assets/logos/svg/lockup-horizontal-white.svg` or `assets/logos/svg/lockup-vertical-white.svg` |
| Quiet use on light, such as a document footer | `assets/logos/svg/lockup-horizontal-darkgrey.svg` |
| Quiet use on dark | `assets/logos/svg/lockup-horizontal-lightgrey.svg` |
| Watermark on dark | `assets/logos/svg/catalyst-node-darkgrey.svg` |
| Mark alone, large, on near-black | `assets/logos/svg/catalyst-node-color.svg` |
| Mark alone on light | `assets/logos/svg/catalyst-node-black.svg` |
| App icon shown on a dark page or slide | `assets/logos/svg/app-icon.svg` |
| App icon anywhere else (no glow, cut to the tile) | `assets/logos/svg/app-icon-tile.svg` |
| Social profile picture | `assets/logos/png/social-avatar-1024.png` |
| Browser tab | `assets/logos/favicons/favicon.svg` and `assets/logos/favicons/favicon.ico` |

- Color lockups are drawn for near-black. On a light ground use black or dark grey.
- There is no vertical lockup for light grounds. Use the horizontal black one.
- `assets/logos/svg/catalyst-node-color.svg` has a glow. The glow only works on dark.
- Every SVG also comes as a transparent PNG at 512, 1024 and 2048 px on its longest side, in `assets/logos/png/`. Use SVG when you can.
- Do not stretch, rotate, recolor, outline or crop a mark, or add a shadow to it.
- Do not build a lockup from separate files. The mark inside a lockup is sized and weighted for it.

`assets/logos/README.md` lists every file.

## Clear space and minimum size

**Clear space** is the outer diameter of the core ring, on every side. That is about one eighth of the width of the Catalyst Node. In a lockup, measure the core of the mark in that lockup. The files carry almost no margin, so add the space yourself.

| Artwork | Smallest size | Clear space at that size |
| --- | --- | --- |
| Catalyst Node | 24px | 3px |
| Horizontal lockup | 120px wide | 4px |

Below 120px wide, drop the wordmark and use the Catalyst Node alone. Below 24px, use text. The browser tab icon is the one exception.

The Radial Burst favicon is clear at 32px and up. At 16px its spokes blur into a soft disc. That is a known limit of the drawing. Link `assets/logos/favicons/favicon.svg` as well as the `.ico`, so high-density screens can draw it sharper.

## Iconography

Use [Lucide](https://lucide.dev) icons. WRLD.AI has no icon set of its own.

- Stroke 1.5px, round caps and joins, no fill.
- Sizes 16, 20, 24 and 32px. 24 is the default.
- Color is `currentColor`, so an icon takes the color of its text.
- Give an icon a text label, or an accessible name if it stands alone.
- No emoji as icons.
- The Catalyst Node and the Radial Burst are logos. Do not use them as bullets, loaders or patterns.
- Use a diagram when it explains a real system. Do not draw nodes and spokes as decoration, and do not use glowing brains.

## Components

The starter set has six components: Button, Badge, Card, StatTile, Eyebrow and TopBar. They are plain HTML and CSS, styled by `components/components.css`. Their colors come from the tokens, so they follow the theme without extra code.

| Component | Class | Variants | Use it for |
| --- | --- | --- | --- |
| Button | `.wai-btn` | `.wai-btn--primary`, `.wai-btn--secondary`, `.wai-btn--ghost`. Always add one | Actions, and links that need the weight of a button |
| Badge | `.wai-badge` | `.wai-badge--accent`, `.wai-badge--success` | The state or type of the thing beside it |
| Card | `.wai-card` | `.wai-card--link` makes the whole card one link | One agent, workflow or step, in a set |
| StatTile | `.wai-stat` | `.wai-stat__delta--up` and `.wai-stat__delta--down`, on the change line | One figure and how it changed. Put tiles side by side in one `.wai-stats`, so their lines start level |
| Eyebrow | `.wai-eyebrow` | None | The short label above a heading |
| TopBar | `.wai-topbar` | None. It shows the right logo for the theme | The site header |

Each one has a folder in `components/` with its markup, states and rules, such as `components/Button/README.md`, and a `preview.html` you can open.

If you need something that is not in the set, build it from the tokens and keep to these values:

| What | Token |
| --- | --- |
| Space inside a card | `space-6` |
| Space between blocks | `space-8` |
| Space between page sections | `space-16` |
| Corners: inputs | `radius-sm` |
| Corners: buttons | `radius-md` |
| Corners: cards and tiles | `radius-lg` |
| Corners: badges | `radius-pill` |
| Shadow: card at rest, card on hover, dialog | `shadow-sm`, `shadow-md`, `shadow-lg` |
| Hover and focus timing | `duration-default` with `ease-standard` |

- One main thing per view. That usually means one primary button.
- Every control shows a 2px `focus` ring with a 2px gap when it has keyboard focus.
- Motion is short and exact. No bounce. The stylesheet cuts durations to 1ms when the visitor asks for reduced motion, as long as you use the duration tokens.

## Using this system

**In a web page.** Copy `colors_and_type.css`, `tokens/tokens.css` and the `fonts/` folder into your project and keep their relative positions. To use the components, copy `components/components.css` too. TopBar also needs the two lockups it shows, `assets/logos/svg/lockup-horizontal-color.svg` and `assets/logos/svg/lockup-horizontal-black.svg`. Then start each page from this, with the stylesheets in this order:

```html
<!doctype html>
<html lang="en" data-theme="dark">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Page name - WRLD.AI</title>
    <link rel="stylesheet" href="colors_and_type.css">
    <link rel="stylesheet" href="components/components.css">
  </head>
  <body>
  </body>
</html>
```

The first file gives you the fonts, every token as a CSS variable, and base styles for the page, headings, text, links, code and focus. The page has no margin, so give your content its own padding. The second adds the component classes. Dark is the default. Set `data-theme="light"` on `<html>` to switch the page. You can also set it on one section; give that section its own `surface-0` background and `ink` text color.

```css
.notice {
  background: var(--surface-1);
  color: var(--ink);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
}
.notice a { color: var(--accent-ink); }
```

**In another tool.** `tokens/tokens.json` holds every value for both themes, with a usage note on each token.

**If you are an AI agent.** Read this page first, then `brand/wrld-ai.md` for copy. Take values from the tokens and logos from the files. If a fact is missing, such as a price, a customer or where data is stored, ask for it.

**Before you ship, check:**

- The name reads `WRLD.AI` everywhere in text.
- Every color in your CSS is a token, and none of them is an artwork token.
- The logo file matches the ground it sits on and has its clear space.
- Text and icons pass contrast in both themes.
- Every claim is on the approved list or has been signed off.

**Where things live.** The source is [WRLDInc/Design.WRLD.AI](https://github.com/WRLDInc/Design.WRLD.AI), and the reference site is <https://design.wrld.ai>. Report a problem as a GitHub issue. The marks and this material belong to WRLD Inc.; see `LICENSE` for who may use them. The fonts keep their own open licenses, in the `fonts/` folder.

## Changes from WRLD.Design

[WRLD.Design](https://wrld.design) is the design system for the parent brand. WRLD.AI takes its voice, spacing, shadow and motion scales from there. Where the two differ, this page wins for WRLD.AI work.

| Topic | WRLD.Design | WRLD.AI |
| --- | --- | --- |
| Positioning | Describes WRLD.AI as an AI assistant product | Managed AI Service Provider, with the line "Managed Intelligence. Measurable Efficiency." |
| Palette | Blue, sky and amber over greyscale | Adds `ultraviolet` and `optimization-lime` |
| Use of color | Accents on interactive moments only | Also carries meaning at rest: primary buttons, success and emphasis |
| Theme | Dark and light as equals, near-black `#0A0A0A` | Dark first, near-black `#0F0F0F` |
| Logo | 18-ray WRLD starburst | Catalyst Node, with the Radial Burst for avatar and favicon |
| Node imagery | Neural network diagrams are ruled out | That rule is replaced: the Catalyst Node is the primary mark. Glowing brains and decorative node art are still out |
| Type | Montserrat, Ubuntu, Ubuntu Mono | Barlow Semi Condensed, Barlow, Ubuntu Mono, all provisional |
