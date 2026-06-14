# BOOK.NOTE 📚✨

> Your documents, finally conversational.

[![Live Demo](https://img.shields.io/badge/Live-booknote--ten.vercel.app-22c55e?style=for-the-badge)](https://booknote-ten.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-14-black?style=for-the-badge&logo=nextdotjs)](https://nextjs.org)
[![Supabase](https://img.shields.io/badge/Supabase-pgvector-3ecf8e?style=for-the-badge&logo=supabase)](https://supabase.com)
[![Open Source](https://img.shields.io/badge/Open%20Source-MIT-blue?style=for-the-badge)](./LICENSE)

BOOK.NOTE is an open-source AI reading studio for people who want to think with their own library. Upload PDFs, books, scans, notes, and markdown. Ask cited questions, search by meaning, generate study kits, create notebook workspaces, publish selected resources, and explore a Fable-style community graph.

🚀 **Live app:** [https://booknote-ten.vercel.app](https://booknote-ten.vercel.app)

![BOOK.NOTE animated product preview](./public/preview/booknote-preview.gif)

🎬 **Application preview video:** [Watch the MP4 walkthrough](./public/preview/booknote-preview.mp4)

## What You Can Build With It 🧠

| Possibility | What BOOK.NOTE Unlocks |
|---|---|
| 📖 Personal AI library | Ground every answer in your own uploaded sources with page-aware citations. |
| 🔎 Semantic search | Search concepts across documents instead of chasing exact keywords. |
| 🗂 Notebook workspaces | Group sources into multi-document research spaces for cross-book synthesis. |
| 🎙 Audio learning | Turn summaries and scripts into narrated study/audio experiences. |
| 🧪 Study generation | Produce flashcards, outlines, FAQs, quizzes, briefings, and study guides. |
| 🌐 Social discovery | Publish selected notebooks/documents, follow readers, and clone public resources. |
| 🧩 Adapter playground | Swap LLMs, embeddings, OCR, storage, TTS, and STT providers behind clean interfaces. |
| 💳 Product foundation | Billing, usage metering, auth, and deployment paths are already shaped for SaaS experiments. |

## Why It Is Interesting ✨

BOOK.NOTE is not just a chat box over files. It is a full reading intelligence stack:

- 🧠 **RAG-first architecture** with chunking, retrieval, citation slips, and prompt packs.
- 🧬 **pgvector inside Supabase** so search, app data, and auth stay in one operational system.
- 🎛 **Provider adapters** for LLMs, embeddings, OCR, storage, TTS, and STT.
- 🪩 **Polaroid Holo design system** for a softer, more memorable AI productivity UI.
- 👥 **Fable-style community layer** with public discovery, followers, comments, and cloning.
- 🛡 **Private-uploads-first guardrails** so user files are not treated like a public catalog.

## Tech Stack 🛠

| Layer | Choice |
|---|---|
| App | Next.js 14 App Router, React, TypeScript |
| Styling | Tailwind CSS + custom design tokens |
| Auth / DB / Storage | Supabase |
| Vector search | Postgres + pgvector |
| AI | Anthropic Claude or OpenAI |
| Embeddings | OpenAI or Gemini adapters |
| Parsing | Local PDF/DOCX/text parsing with optional OCR provider hooks |
| Voice | Browser speech, ElevenLabs, OpenAI TTS hooks |
| Payments | Stripe |
| Deploy | Vercel |

## Quickstart ⚡

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For a full production setup, read [BUILD_GUIDE.md](./BUILD_GUIDE.md).

## Environment Variables 🔐

Start with `.env.example`, then configure the providers you want:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

The app can run in local mock mode for exploration, then graduate to Supabase/Vercel for production.

## Repository Map 🗺

```text
booknote/
├── src/app/                  # App Router pages and API routes
├── src/components/           # Polaroid cards, workspace UI, chat, voice, upload
├── src/lib/adapters/         # Swappable provider boundaries
├── src/lib/rag/              # Chunking, retrieval, generation, prompts
├── src/styles/               # Design tokens
├── supabase/migrations/      # Postgres, pgvector, RLS, social graph, billing
├── docs/                     # Architecture, API map, launch plan, prompt pack
├── design/                   # Design system notes and explorations
└── public/preview/           # README GIF and preview video
```

## Roadmap Ideas 🌱

- Collaborative reading rooms and book-club threads.
- Shareable public notebook pages with citation-aware comments.
- Import pipelines for public-domain and open-access libraries.
- Local-first model support for privacy-sensitive research.
- Browser extension for clipping essays, papers, and articles.
- Mobile companion for listening and spaced repetition.

## Contributing 🤝

Pull requests are welcome. A good first contribution is:

- add a new output prompt,
- improve a provider adapter,
- harden RLS policies,
- expand the social feed UI,
- add tests around ingestion/retrieval,
- or polish accessibility states.

Please keep the product principle intact: **user uploads are private unless explicitly shared.**

## License 📄

MIT License. See [LICENSE](./LICENSE).

## Content Guardrails 🧭

BOOK.NOTE is private-uploads-first. It is not a scraping tool, paywall bypass, or unlicensed catalog system. Public discovery should prioritize public-domain, open-access, government, or user-authored materials.
