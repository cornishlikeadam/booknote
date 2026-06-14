# BOOK.NOTE — Production Prompt Pack

These are **product prompts** wired into the orchestration layer (`src/lib/rag/prompts.ts`) — not chatbot prompts. Each maps to a route and a UI surface. All grounded prompts share two hard rules: answer ONLY from supplied context, and cite with `[[cite:CHUNK_ID]]` markers the UI converts into pinned citation slips.

| # | Prompt | Code export | Used by | Output surface |
|---|---|---|---|---|
| 1 | Grounded document assistant | `GROUNDED_ASSISTANT_SYSTEM` | `POST /api/chat` (single doc) | Reader chat + citation slips |
| 2 | Cross-book synthesis engine | `SYNTHESIS_SYSTEM` | `POST /api/chat` (multi doc) | Chat w/ themes, contradictions, takeaways sections |
| 3 | Personalized summarizer | `personalizedSummaryPrompt(profile, goal)` | `POST /api/outputs` kind=summary | Summary card + export |
| 4 | Study notes + flashcards | `studyNotesPrompt()` | kind=notes / kind=flashcards | Notes view, flashcard deck |
| 5 | Action steps extractor | `actionStepsPrompt(profile)` | kind=actions | Checklist card |
| 6 | Short-form script mode | `scriptModePrompt()` | kind=script | Hook/Body/CTA script — Creator Pack |
| 7 | Audio narration prep | `narrationPrepPrompt()` | kind=narration → TTS | Voice-ready rewrite (no inline citations, short sentences, spoken transitions) |
| 7a | Dual-host podcast workflow | `PODCAST_SCRIPT_WORKFLOW` | kind=podcast → `/api/voice/tts` per segment | Host A / Host B script with male/female voice intent |
| 8 | Semantic search explainer | `searchExplainerPrompt()` | `POST /api/search` (explain=true) | One-line relevance note per result |
| 9 | Resume/work bridge | `resumeBridgePrompt()` | kind=resume_bullets | Career Pack / Resume.Beer integration |
| 10 | Persona extraction (JSON) | `personaExtractionPrompt(role, objective)` | structured outputs (zod-validated) | `extracted_nodes[]` with relevance scores |

## Dual-host podcast workflow
`PODCAST_SCRIPT_WORKFLOW` formats retrieved context into a JSON-only two-host audio script:

1. Identify 4-6 source-backed beats worth discussing aloud.
2. Assign Host A as the lower/male lead voice and Host B as the brighter/female cohost voice.
3. Alternate Host A and Host B for 12-18 short spoken segments.
4. Keep claims grounded with `[[cite:CHUNK_ID]]` markers while avoiding markdown, SSML, sound effects, and narrator lines.
5. Return `title`, `hosts`, and `segments`; the audio client strips citation markers before requesting TTS.

## Anti-hallucination contract (applies to 1, 2, 10)
1. Context blocks are delimited and id-tagged server-side; the model never sees raw user files.
2. "If the context contains insufficient data, state explicitly that information is absent."
3. Every substantive claim carries a citation marker; uncited claims are stripped by the response parser as a hard guard.
4. Structured outputs validated with zod; invalid JSON → one retry at temperature 0 → graceful error.

## Tier routing (cost control)
Prompts 3–9 default to the `fast` model tier; prompts 1–2 and 10 use the `smart` tier. Tiers are set per-provider in `src/lib/adapters/llm/` — see `docs/COST_CONTROL.md`.
