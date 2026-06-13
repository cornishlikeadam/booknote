import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotebookWorkspace } from "@/components/notebook-workspace";
import type { NotebookSourceWithDoc, Output } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function NotebookPage({ params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();

  const db = supabaseAdmin();
  const { data: notebook } = await db.from("notebooks").select("*").eq("id", params.id).eq("owner", user.id).single();
  if (!notebook) notFound();

  const { data: sourceRows } = await db.from("notebook_sources").select("*").eq("notebook_id", params.id).eq("owner", user.id);
  const sourceDocIds = ((sourceRows as any[]) ?? []).map((s) => s.document_id);

  let sourceDocs: any[] = [];
  if (sourceDocIds.length > 0) {
    const { data } = await db.from("documents").select("id, title, status, mime_type, page_count").in("id", sourceDocIds);
    sourceDocs = (data as any[]) ?? [];
  }
  const sources: NotebookSourceWithDoc[] = ((sourceRows as any[]) ?? [])
    .map((s) => ({ ...s, document: sourceDocs.find((d) => d.id === s.document_id) }))
    .filter((s) => s.document);

  const { data: outputRows } = await db
    .from("outputs").select("*").eq("notebook_id", params.id).order("created_at", { ascending: false });
  const outputs: Output[] = (outputRows as Output[]) ?? [];

  const { data: allDocs } = await db
    .from("documents").select("id, title, status").eq("owner", user.id).order("created_at", { ascending: false });
  const available = ((allDocs as any[]) ?? [])
    .filter((d) => !sourceDocIds.includes(d.id))
    .map((d) => ({ id: d.id, title: d.title, status: d.status }));

  return (
    <main className="mx-auto flex h-screen max-w-7xl flex-col px-6 py-6">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <Link href="/notebooks" className="bn-sys underline decoration-dotted underline-offset-4">← notebooks</Link>
          <h1 className="bn-book-text text-3xl">{notebook.title}</h1>
          {notebook.description && <p className="mt-1 max-w-2xl text-graphite">{notebook.description}</p>}
        </div>
        <ThemeToggle />
      </header>

      <NotebookWorkspace
        notebookId={notebook.id}
        initialSources={sources}
        initialOutputs={outputs}
        initialAvailable={available}
      />
    </main>
  );
}
