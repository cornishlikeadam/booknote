# BOOK.NOTE — 90-Day Launch Plan

Machine vs. output, in order. Software earns trust before anything physical ships: **BOOK becomes credible → NOTE becomes useful → FRUIT becomes the physical extension.**

## Weeks 1–3 · The Isolated RAG Engine (Milestone 1)
- Run migration, wire `.env`, deploy nothing yet.
- `/api/upload` → `/api/ingest` → `/api/chat` working end-to-end on YOUR documents.
- Obsess over chunking quality + citation accuracy. This is the product.
- Exit test: ask 20 hard questions of a 300-page PDF; every answer cited, zero invented facts.

## Weeks 4–6 · The Polaroid Holo Shell (Milestone 2)
- Library grid, reader + chat pane, streaming SSE answers, citation slips.
- Port tokens from `design/polaroid-holo.html` once you've finished playing with them.
- Auth + plan gating live. Exit test: a stranger can sign up, upload, ask, and understand the answer's sources without help.

## Weeks 7–9 · Multi-Doc Synthesis + Outputs (Milestone 3)
- Checkbox multi-select in library → cross-book chat (synthesis prompt auto-switches).
- Output engine: summary, notes, flashcards, actions, script. Exports (md/pdf).
- Voice: read-aloud (metered) + speech input. Stripe live mode: Free / Pro / Creator Pack.

## Weeks 10–13 · Polish, Meter, Launch (Milestone 4)
- Usage dashboards (PostHog), cost-per-user review against `usage_events`.
- Onboarding: first-upload magic moment ≤ 60 seconds to first cited answer.
- Soft launch to 25 design-conscious readers/students/creators. Iterate on retention, not features.

## Explicitly NOT in the first 90 days
- Public-domain catalog seeding (phase 2)
- Resume.Beer deep integration (bridge prompt exists; full product later)
- Offline flash drive / Nomad vault (phase 3 — adapter layer already keeps the door open)
- Native mobile apps, publisher licensing, social features
