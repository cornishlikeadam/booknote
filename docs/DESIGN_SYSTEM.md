# BOOK.NOTE Design System — "Polaroid Holo" / "Holo Chronicles"

> **The one file that controls everything visual is `src/styles/design-tokens.css`.**
> Every color, radius, shadow, glow, typeface, and motion curve in the app reads from the CSS
> variables in that file. Change a value there and the entire product shifts. This document
> explains the *thinking* behind those tokens so you (or any designer/developer) can extend
> the system without breaking its character.

---

## 1. Design thesis

**Apple clarity × Polaroid nostalgia × holographic future.**

The product should feel like *holding a future archive*, not opening a generic SaaS panel.
Three forces stay in tension on every screen:

| Force | What it contributes | Where you see it |
|---|---|---|
| **Apple** | Disciplined spacing, type hierarchy, generous whitespace, calm confidence | Layout grid, display font, restraint everywhere |
| **Polaroid** | Bordered cards, warm paper, thumbnail-first browsing, kept-artifact emotion | Library cards, the reader frame, caption strips |
| **Hologram** | Iridescent edge glows, translucent layers, spectral dividers, gentle motion | AI touchpoints only: chat, citations, voice orb, scan line |

**The cardinal rule: the hologram only appears where the AI is.** Paper is the default state
of the world; light is the signature of intelligence. If a surface glows but no AI is acting
on it, the design is wrong.

---

## 2. The two themes

Both themes ship complete in `design-tokens.css` and share every component recipe.

### Theme 1 — Polaroid Holo (`:root`, default, light)
The daylight theme from the Founder Blueprint. Warm ivory, instant-photo cards, prism accents.

### Theme 2 — Holo Chronicles (`[data-theme="nvh"]`, dark)
The Neo-Vintage Holographic theme from the Engineering Spec. Obsidian void, parchment frames,
HUD cyan. Built for 10-hour reading sprints.

Toggle by setting `data-theme="nvh"` on `<html>` — the `<ThemeToggle />` component
(`src/components/theme-toggle.tsx`) does exactly this and persists the choice.

---

## 3. Color

### Polaroid Holo (light)

| Token | Value | Role |
|---|---|---|
| `--bn-bg` | `#FBF7F0` | Warm ivory base — never cold gray |
| `--bn-card` | `#FFFDF8` | Instant-photo card face |
| `--bn-frame` | `#F0E6D2` | Parchment / vintage Apple cream frame |
| `--bn-hairline` | `#E2D9C8` | Hairline pearl dividers — never heavy black borders |
| `--bn-ink` | `#141414` | Primary text, near-black |
| `--bn-ink-2` | `#4C4C4C` | Graphite secondary |
| `--bn-ink-3` | `#8A8276` | Captions, metadata |
| `--bn-accent` | `#00F2FE` | Electric cyan — AI intervention points |
| `--bn-accent-2` | `#4FACFE` | Prism blue — gradient partner |
| `--bn-lilac` | `#C4B5FD` | Soft lilac accent |
| `--bn-blush` | `#FFD6E8` | Blush hologram accent |
| `--bn-alert` | `#FF5F56` | Subtle crimson — destructive actions, contradiction flags |
| `--bn-prism` | cyan→blue→lilac→blush gradient | Edges, rings, active states |

### Holo Chronicles (dark) — overrides

| Token | Value | Role |
|---|---|---|
| `--bn-bg` | `#0D1117` | Deep slate/obsidian void |
| `--bn-card` | `#11161F` | Raised card surface |
| `--bn-frame` | `#F0E6D2` | Parchment stays — the physical layer survives the dark |
| `--bn-ink` | `#F0E6D2` | Text inverts to parchment |
| Accents | unchanged | Cyan/prism glow harder against the void |

**Usage rules**
- Cyan (`--bn-accent`) is reserved for AI: active queries, vector matches, streaming text,
  citation markers. Don't use it for ordinary links or decorative flair.
- Crimson (`--bn-alert`) means destruction or contradiction. Nothing else.
- Dividers are hairlines (`--bn-hairline`), never solid black strokes.
- The prism gradient is an *edge* treatment (rings, top borders, underlines) — never a fill
  behind body text.

---

## 4. Typography — two voices

The type system encodes the product's central metaphor: **organic narrative vs. synthetic
intelligence.**

| Voice | Token | Stack | Used for |
|---|---|---|---|
| **The Book** | `--bn-font-book` | Georgia / Times New Roman, serif | Document content, extracted text, generated long-form prose. 1.6 line-height, generous letter spacing — reads like a hardcover. |
| **The System** | `--bn-font-system` | SF Mono / Courier New, mono | Everything the machine says *about itself*: metadata, statuses, AI labels, citations, buttons, terminal-style chrome. |
| **Display** | `--bn-font-display` | SF Pro / Helvetica Neue / Inter | Marketing headlines and large numerals only. |

Utility classes: `.bn-book-text` and `.bn-sys` (defined in `design-tokens.css`).
If a string describes the *state of the machine*, it's mono. If it's *content for a human
reader*, it's serif. When in doubt: mono for chrome, serif for prose.

---

## 5. Shape, depth, motion

- **Radius:** cards `--bn-radius-card` (22px — modernized instant-photo frames), chips 10px.
- **Shadows:** `--bn-shadow-card` resting, `--bn-shadow-lift` on hover. Soft lift only —
  no loud gamer effects.
- **Glow:** `--bn-glow` is the AI-active ring. Applied via `.bn-holo-edge` or focus states.
- **Motion:** every transition uses `--bn-motion` (200ms, calm ease). Range is 150–250ms.
  Nothing bounces. Nothing spins except the scan line and the voice orb's spectral ring.
- **Reduced motion:** all animations collapse under `prefers-reduced-motion: reduce` —
  already wired in the tokens file.

---

## 6. Signature components (the recipes)

All implemented as classes in `design-tokens.css` with React counterparts in `src/components/`.

### `.bn-polaroid` — the library card (`polaroid-card.tsx`)
A document is a kept artifact. White instant-photo face, thick bottom **caption strip**
carrying title, file type, and last insight in the system voice. Hover = subtle lift +
prism edge whisper. This is the unit of the whole library; if it stops feeling like a
photograph of a book, recalibrate.

### `.bn-holo-edge` — the prism ring
A 1px conic prism border for AI-active surfaces (chat panel while streaming, selected
documents in cross-book mode). Use sparingly — at most one or two glowing elements per view.

### `.bn-scanline` — the ingestion animation (`upload-dropzone.tsx`)
No spinners. While a document parses, a thin cyan line sweeps down the Polaroid thumbnail —
the visual of OCR/vectorization happening in real time. Status text underneath in mono:
`PARSING → CHUNKING → EMBEDDING → READY`.

### `.bn-citation-slip` — citations (`citation-slip.tsx`)
Citations are elegant pinned paper slips, not bland footnote chips: parchment background,
slight rotation (±0.5°), mono label `[1] Document Title — p. 42`, cyan left pin. Clicking
scrolls/links to the source passage.

### `.bn-voice-orb` — voice mode (`voice-orb.tsx`)
A floating orb with a spectral prism ring that breathes while listening; live transcript
appears in a soft glass halo. Glass (blur + translucency) appears **only** behind voice
tools and search overlays — nowhere else.

### `.bn-sys` chrome
Status pills, mode labels (`[AI LAYER ACTIVE]`, `[SYS_SYNTHESIS]`), and keyboard-ish
affordances render in mono with letter-spacing, echoing the spec's "mechanical command
terminal" framing.

---

## 7. Layout patterns per screen

| Screen | Pattern |
|---|---|
| **Landing** | Cinematic-but-clean. One hero CTA ("Upload and ask"), exactly three cards: Ask / Search / Listen. |
| **Library** | Polaroid grid, thumbnail-first, dropzone as the first card. Processing cards show the scan line. |
| **Reader** | Split pane: left = document text inside a heavy Polaroid frame (serif), right = grounded chat with citation slips and one-tap output actions. |
| **Search** | Single global field, results grouped by document, snippets with highlighted matches. |
| **Billing** | Free and Pro plan cards; the Pro card wears the prism edge. |

Spacing is Apple-disciplined: an 8px base grid, whitespace doing the hierarchy work that
borders would otherwise do.

---

## 8. How to play with it

1. Open `src/styles/design-tokens.css`.
2. Change `--bn-accent` / `--bn-accent-2` to re-tint every AI touchpoint at once
   (e.g., NOT2L8 hot pink `#FF2E92` + cyan for a brand crossover skin).
3. Change `--bn-bg` and `--bn-frame` to retune the paper warmth.
4. Adjust `--bn-radius-card` between 20–24px to taste.
5. Add a third theme by copying the `[data-theme="nvh"]` block under a new attribute,
   e.g. `[data-theme="not2l8"]` — the toggle component just needs the new name added.

Nothing else in the codebase hardcodes a color. The Tailwind config maps utility classes
(`bg-bn-card`, `text-bn-ink`, etc.) straight onto these variables.

---

## 9. Don'ts (the fastest ways to break the character)

- Don't use cold gray backgrounds. Ivory or obsidian — never `#F5F5F5`.
- Don't glow things the AI isn't touching.
- Don't use heavy black borders; hairlines only.
- Don't render system chrome in the serif, or book prose in the mono.
- Don't exceed 250ms on transitions or add bounce/elastic easing.
- Don't stack more than one glass surface per view.
