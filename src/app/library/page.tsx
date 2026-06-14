import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { PolaroidCard, type DocCard } from "@/components/polaroid-card";
import { UploadDropzone } from "@/components/upload-dropzone";
import { ThemeToggle } from "@/components/theme-toggle";

export const dynamic = "force-dynamic";

const placeholderDocs: DocCard[] = [
  {
    id: "placeholder-architecture-notes",
    title: "Architecture of Attention",
    status: "ready",
    mime_type: "application/pdf",
    page_count: 184,
    created_at: "2026-06-12T14:30:00.000Z",
    is_public: false,
    collection: "Research",
    summary: "A marked-up reading packet on durable focus, interface quietness, and humane AI study systems.",
    tags: ["research", "annotated", "systems"],
    accent: "hsl(184 92% 45%)",
    wash: "hsl(184 92% 50% / 0.18)",
    href: "#",
  },
  {
    id: "placeholder-market-brief",
    title: "Narrative Markets Brief",
    status: "ready",
    mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    page_count: 42,
    created_at: "2026-06-11T10:00:00.000Z",
    is_public: true,
    collection: "Strategy",
    summary: "A concise briefing set with competitive positioning, audience cues, and launch language to reuse.",
    tags: ["strategy", "shared", "brief"],
    accent: "hsl(36 95% 50%)",
    wash: "hsl(36 95% 61% / 0.18)",
    href: "#",
  },
  {
    id: "placeholder-lecture-transcript",
    title: "Embodied Cognition Lecture Transcript",
    status: "processing",
    mime_type: "text/plain",
    page_count: 26,
    created_at: "2026-06-10T18:40:00.000Z",
    collection: "Study",
    summary: "Transcript import is being indexed for semantic search, citations, and notebook-ready excerpts.",
    tags: ["lecture", "indexing", "study"],
    accent: "hsl(211 98% 56%)",
    wash: "hsl(211 98% 65% / 0.2)",
    progress: 68,
    href: "#",
  },
  {
    id: "placeholder-product-journal",
    title: "BOOK.NOTE Product Journal",
    status: "uploaded",
    mime_type: "text/markdown",
    page_count: 15,
    created_at: "2026-06-09T13:25:00.000Z",
    collection: "Notes",
    summary: "Design journal entries, roadmap fragments, and rough-cut prompts queued for structure extraction.",
    tags: ["notes", "draft", "queued"],
    accent: "hsl(280 56% 50%)",
    wash: "hsl(280 56% 56% / 0.18)",
    progress: 38,
    href: "#",
  },
  {
    id: "placeholder-legal-scan",
    title: "Licensing Appendix Scan",
    status: "error",
    mime_type: "application/pdf",
    page_count: null,
    created_at: "2026-06-08T09:10:00.000Z",
    collection: "Review",
    summary: "The source needs a cleaner copy before extraction can finish and citations can be trusted.",
    tags: ["review", "scan", "source"],
    accent: "hsl(4 100% 58%)",
    wash: "hsl(4 100% 67% / 0.16)",
    href: "#",
  },
  {
    id: "placeholder-reading-club",
    title: "Reading Club: The Making of Meaning",
    status: "ready",
    mime_type: "application/pdf",
    page_count: 96,
    created_at: "2026-06-07T16:15:00.000Z",
    is_public: false,
    collection: "Community",
    summary: "Discussion-ready excerpts, chapter prompts, and reference notes for a small group reading sprint.",
    tags: ["club", "questions", "audio"],
    accent: "hsl(154 65% 43%)",
    wash: "hsl(154 65% 55% / 0.18)",
    href: "#",
  },
];

const shelfTags = ["all sources", "research", "strategy", "study", "shared"];
const navItems = [
  { href: "/notebooks", label: "notebooks" },
  { href: "/feed", label: "discover feed" },
  { href: "/search", label: "semantic search" },
  { href: "/billing", label: "plan" },
];

const cardPalettes = [
  ["hsl(184 92% 45%)", "hsl(184 92% 50% / 0.18)"],
  ["hsl(36 95% 50%)", "hsl(36 95% 61% / 0.18)"],
  ["hsl(211 98% 56%)", "hsl(211 98% 65% / 0.2)"],
  ["hsl(154 65% 43%)", "hsl(154 65% 55% / 0.18)"],
] as const;

function docsToCards(docs: any[]): DocCard[] {
  return docs.map((doc, index) => {
    const [accent, wash] = cardPalettes[index % cardPalettes.length];
    const metadata = doc.metadata && typeof doc.metadata === "object" ? doc.metadata : {};
    const summary =
      typeof metadata.summary === "string"
        ? metadata.summary
        : doc.status === "ready"
          ? "Ready for grounded chat, semantic search, notebooks, and social discovery."
          : "Import is being prepared for search, citations, and notebook workflows.";

    return {
      id: doc.id,
      title: doc.title,
      status: doc.status,
      mime_type: doc.mime_type,
      page_count: doc.page_count,
      created_at: doc.created_at,
      is_public: doc.is_public ?? false,
      collection: doc.source === "public_domain" ? "Catalog" : "Library",
      summary,
      tags: [
        doc.status === "ready" ? "citation-ready" : "indexing",
        doc.is_public ? "shared" : "private",
        doc.source === "public_domain" ? "public-domain" : "upload",
      ],
      accent,
      wash,
      progress: doc.status === "ready" ? 100 : doc.status === "error" ? 100 : 64,
    };
  });
}

export default async function Library() {
  const supabase = supabaseServer();
  const { data: docs } = await supabase
    .from("documents")
    .select("id, title, status, mime_type, page_count, created_at, is_public, source, metadata")
    .order("created_at", { ascending: false });

  const shelfDocs = docs?.length ? docsToCards(docs as any[]) : placeholderDocs;
  const readyCount = shelfDocs.filter((doc) => doc.status === "ready").length;
  const activeCount = shelfDocs.filter((doc) => doc.status === "processing" || doc.status === "uploaded").length;
  const tagCount = new Set(shelfDocs.flatMap((doc) => doc.tags ?? [])).size;

  return (
    <main className="bn-library-shell min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <section className="mx-auto flex max-w-7xl flex-col gap-8">
        <header className="bn-glass-panel p-5 sm:p-7">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <p className="bn-sys">[LIBRARY] {shelfDocs.length} documents</p>
              <h1 className="font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl">
                Your library
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-7 text-graphite">
                A calm shelf for source material, active imports, and AI-ready notes.
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {shelfTags.map((tag, index) => (
                  <span key={tag} className={`bn-filter-chip ${index === 0 ? "is-active" : ""}`}>
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-2 lg:justify-end">
              {navItems.map((item) => (
                <Link key={item.href} href={item.href} className="bn-filter-chip">
                  {item.label}
                </Link>
              ))}
              <ThemeToggle />
            </nav>
          </div>

          <dl className="mt-6 grid gap-4 border-t border-hairline pt-5 sm:grid-cols-3">
            <div>
              <dt className="bn-sys">ready</dt>
              <dd className="mt-1 text-3xl font-semibold text-ink">{readyCount}</dd>
            </div>
            <div>
              <dt className="bn-sys">active imports</dt>
              <dd className="mt-1 text-3xl font-semibold text-ink">{activeCount}</dd>
            </div>
            <div>
              <dt className="bn-sys">tag vocabulary</dt>
              <dd className="mt-1 text-3xl font-semibold text-ink">{tagCount}</dd>
            </div>
          </dl>
        </header>

        <div className="grid gap-5 lg:grid-cols-[minmax(280px,360px),1fr]">
          <aside className="flex flex-col gap-5">
            <UploadDropzone />

            <section className="bn-glass-panel p-5">
              <p className="bn-sys">shelf signals</p>
              <div className="bn-tag-row mt-4">
                {["citation-ready", "OCR queue", "audio source", "shared notes", "needs review"].map((tag, index) => (
                  <span key={tag} className={`bn-tag ${index === 0 ? "is-accent" : ""}`}>
                    {tag}
                  </span>
                ))}
              </div>
            </section>
          </aside>

          <section className="grid auto-rows-fr gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {shelfDocs.map((doc, index) => (
              <PolaroidCard key={doc.id} doc={doc} index={index} />
            ))}
          </section>
        </div>
      </section>
    </main>
  );
}
