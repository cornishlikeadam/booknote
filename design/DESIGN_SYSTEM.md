# BOOK.NOTE Design System — "Polaroid Holo"

> Apple clarity × Polaroid nostalgia × holographic future.
> The product should feel like holding a future archive, not opening a generic SaaS panel.

**Playground:** open `design/polaroid-holo.html` in any browser. No build step. Edit tokens live, flip themes, then hit **Copy tokens as CSS** and paste into `src/styles/design-tokens.css`.

## Two themes, one system

| | Polaroid Holo (default, light) | NVH — Neo-Vintage Holographic (dark) |
|---|---|---|
| Background | `#FBF7F0` warm ivory | `#0D1117` deep slate/obsidian |
| Primary text | `#141414` near-black | `#F0E6D2` warm parchment |
| Secondary text | `#4C4C4C` graphite | `#8B949E` |
| Holo accent | `#57C7DC → #B9A7E8` prism cyan → lilac | `#00F2FE → #4FACFE` electric cyan |
| Alert | `#E2574C` | `#FF5F56` crimson |
| Mood | collectible, tactile, premium | command-terminal, 10-hour reading sprints |

Light is the launch default (founder blueprint). NVH dark is the reading-mode / power-user theme (Bookfruit spec). Both ship from the same token file — theme is one `data-theme="nvh"` attribute.

## Typography hierarchy — organic vs. synthetic
- **Content (the book voice):** Georgia / Times New Roman serif, ~1.6 line height, generous letter spacing. High-end hardcover feel.
- **System (the machine voice):** SF Mono / ui-monospace / Courier New. Everything *around* the book — metadata, AI tags, citations, terminal — reads as a mechanical command layer. The contrast between the two IS the brand.
- **UI chrome:** native system sans (-apple-system stack) for buttons and controls. Quiet, Apple-calm.

## Visual rules
- Card radius 20–24px — modernized instant-photo frames.
- Hairline dividers (pearl/chrome at ~10% ink) — never heavy black borders.
- Motion 150–250ms, subtle lift, no gamer effects. `prefers-reduced-motion` respected.
- Depth used sparingly: soft glass behind voice tools and search overlays only.
- Boldness budget is spent on ONE place per screen: the holographic AI layer (scan line, synthesis block, voice orb). Everything else stays disciplined.

## Signature components (all demoed in the playground)
1. **Polaroid library card** — image area + bottom caption strip (title, type, last insight, status pill).
2. **Ingestion scan line** — cyan holographic line sweeping the thumbnail during OCR/processing. Replaces spinners.
3. **Voice orb** — spectral rotating ring + breathing core + live transcript halo.
4. **Citation slips** — pinned-paper slips with tape detail, slight rotation, source + page + match score. Never bland footnote chips.
5. **Holo tabs** — gradient-glow selected state for output modes (Summary / Notes / Script / Audio).
6. **Reader card + AI synthesis block** — serif quote with mono `[SYS_SYNTHESIS]` annotation (Fig 01 of the spec).
7. **Workspace terminal** — the cross-book vector reconciliation window (Fig 02), strongest in NVH.
8. **Memory ribbon** — horizontal reel of highlights, notes, and generated outputs.

## Where it lives in code
- Tokens: `src/styles/design-tokens.css` (imported by `src/app/globals.css`)
- Components: `src/components/` (polaroid-card, voice-orb, citation-slip, theme-toggle, …)
- Tailwind reads the CSS variables, so token edits propagate everywhere.
