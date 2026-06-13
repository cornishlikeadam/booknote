import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { ChatPanel } from "@/components/chat-panel";

export const dynamic = "force-dynamic";

export default async function Reader({ params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: doc } = await supabase
    .from("documents").select("*").eq("id", params.id).single();
  if (!doc) notFound();

  const { data: chunks } = await supabase
    .from("chunks")
    .select("chunk_index, content, page")
    .eq("document_id", doc.id)
    .order("chunk_index")
    .limit(30);

  return (
    <main className="mx-auto grid h-screen max-w-7xl grid-rows-[auto_1fr] gap-4 px-6 py-6 lg:grid-cols-2 lg:grid-rows-1">
      {/* Left: the book, in its Polaroid frame */}
      <section className="bn-polaroid flex flex-col overflow-hidden pb-0">
        <div className="flex items-center justify-between px-2 pb-3">
          <Link href="/library" className="bn-sys">← library</Link>
          <span className="bn-sys">{doc.page_count ?? "?"} pages</span>
        </div>
        <h1 className="bn-book-text px-2 text-2xl">{doc.title}</h1>
        <div className="mt-4 flex-1 space-y-6 overflow-y-auto px-2 pb-6">
          {(chunks as any[])?.map((c) => (
            <div key={c.chunk_index}>
              {c.page && <p className="bn-sys mb-1">p. {c.page}</p>}
              <p className="bn-book-text">{c.content}</p>
            </div>
          ))}

          {(chunks?.length ?? 0) === 0 && (
            <p className="bn-sys">No text indexed yet — processing may still be running.</p>
          )}
        </div>
        <div className="bn-caption">reader · extracted text view</div>
      </section>

      {/* Right: grounded chat */}
      <section className="flex flex-col overflow-hidden rounded-polaroid border border-hairline bg-card p-4 shadow-polaroid">
        <ChatPanel documentIds={[doc.id]} />
      </section>
    </main>
  );
}
