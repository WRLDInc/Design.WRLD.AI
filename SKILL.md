---
name: wrld-ai-design
description: Use this skill to design or build anything for WRLD.AI, the Managed AI Service Provider from WRLD - sites, app screens, decks, client documents, social images and prototypes. Contains the brand rules, voice and approved claims, color and type tokens, fonts and logo files. For other WRLD brands (WRLD.Tech, WRLD.Host and the rest), use the WRLD.Design skill instead.
user-invocable: true
---

# WRLD.AI design skill

Read `README.md` first. It is the source of truth for the name, voice, color, type, logos and layout. Then use what you need:

- `brand/wrld-ai.md` - positioning, approved and forbidden claims, and what every piece of copy needs.
- `brand/CLAUDE.md` - names and voice shared by all WRLD brands. Read it when a piece mentions more than one.
- `colors_and_type.css` - drop-in stylesheet: fonts, tokens and base element styles. Dark by default, light with `data-theme="light"`.
- `tokens/tokens.json` - every value with a usage note. `tokens/tokens.css` is the same set as CSS variables.
- `components/components.css` - Button, Badge, Card, StatTile, Eyebrow and TopBar. Load it after `colors_and_type.css`. Each component's folder has its markup and rules in a `README.md`.
- `fonts/` - the font files. Use these; do not load them from a font service. All three faces are provisional.
- `assets/logos/` - every logo file. `assets/logos/README.md` says which one goes where.

## How to use this skill

**For a mock, slide, prototype or other visual:** copy the files you need into your output folder and write static HTML the user can open. Link `colors_and_type.css`, then `components/components.css`, and keep `tokens/tokens.css` and `fonts/` in the same positions next to them.

**For production code:** copy the same stylesheets and the logo files you need. Use the component classes where one fits, and role tokens for the rest, so both themes work.

**If the user gives no other direction:** ask what they want to make, who will see it, and whether it sits on a dark or light ground. Then design it.

## Do not skip

- **The name is `WRLD.AI` in text.** Only the logo artwork reads WRLD AI.
- **Dark first.** The ground is `#0F0F0F`. Check light as well.
- **Two marks, two jobs.** The Catalyst Node is the logo and the app icon. The Radial Burst is the social avatar and the favicon. Never merge or swap them, and never even out the spokes.
- **Match the logo to the ground.** Color lockups go on near-black. Use black or dark grey on light.
- **Role tokens, with two exceptions.** Use `accent-ink` for blue text and `success-ink` for positive figures. The exceptions are `near-black` for the label on an `accent` or amber button, and `warm-amber` for upgrade and purchase moments. Tokens that start with `mark-`, `burst-`, `wordmark-`, `mono-` or `favicon-tile` are for artwork.
- **Approved claims only.** No invented customers, results, prices or percentages. `brand/wrld-ai.md` lists what needs sign-off and from whom. Say "AI-assisted".
- **No emoji, no decorative gradients, no glowing brains.** Icons are Lucide, 1.5px stroke, in the text color.
- **Plain ASCII punctuation.**
