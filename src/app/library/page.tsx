import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { PolaroidCard, type DocCard } from "@/components/polaroid-card";
import { UploadDropzone } from "@/components/upload-dropzone";
import { ThemeToggle } from "@/components/theme-toggle";

export const dynamic = "force-dynamic";

export default async function Library() {
  const supabase = supabaseServer();
  const { data: docs } = await supabase
    .from("documents")
    .select("id, title, status, mime_type, page_count, created_at")
    .order("created_at", { ascending: false });

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <p className="bn-sys">[LIBRARY] {docs?.length ?? 0} documents</p>
          <h1 className="bn-book-text text-4xl">Your library</h1>
        </div>
        <nav className="flex items-center gap-3">
          <Link href="/notebooks" className="bn-sys underline decoration-dotted underline-offset-4">notebooks</Link>
          <Link href="/search" className="bn-sys underline decoration-dotted underline-offset-4">search by meaning</Link>
          <Link href="/billing" className="bn-sys underline decoration-dotted underline-offset-4">plan</Link>
          <ThemeToggle />
        </nav>
      </header>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <UploadDropzone />
        {(docs as DocCard[] | null)?.map((d) => <PolaroidCard key={d.id} doc={d} />)}
      </div>

      {(docs?.length ?? 0) === 0 && (
        <p className="bn-sys mt-10 text-center">
          An empty shelf is an invitation. Drop your first document above.
        </p>
      )}
    </main>
  );
}
