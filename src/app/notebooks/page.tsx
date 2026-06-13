import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { NotebookCard, type NotebookCardData } from "@/components/notebook-card";
import { CreateNotebookForm } from "@/components/create-notebook-form";
import { ThemeToggle } from "@/components/theme-toggle";

export const dynamic = "force-dynamic";

export default async function Notebooks() {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();

  let notebooks: NotebookCardData[] = [];
  if (user) {
    const db = supabaseAdmin();
    const { data: nb } = await db.from("notebooks").select("*").eq("owner", user.id).order("created_at", { ascending: false });
    const { data: sources } = await db.from("notebook_sources").select("*").eq("owner", user.id);
    const counts = new Map<string, number>();
    for (const s of (sources as any[]) ?? []) counts.set(s.notebook_id, (counts.get(s.notebook_id) ?? 0) + 1);
    notebooks = ((nb as any[]) ?? []).map((n) => ({ ...n, source_count: counts.get(n.id) ?? 0 }));
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <p className="bn-sys">[NOTEBOOKS] {notebooks.length} workspace{notebooks.length === 1 ? "" : "s"}</p>
          <h1 className="bn-book-text text-4xl">Notebooks</h1>
          <p className="mt-2 max-w-xl text-graphite">
            Group sources from your library, chat across all of them at once, and generate
            Audio Overviews, Mind Maps, Study Guides, FAQs, and Quizzes.
          </p>
        </div>
        <nav className="flex items-center gap-3">
          <Link href="/library" className="bn-sys underline decoration-dotted underline-offset-4">library</Link>
          <ThemeToggle />
        </nav>
      </header>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <CreateNotebookForm />
        {notebooks.map((n) => <NotebookCard key={n.id} notebook={n} />)}
      </div>

      {notebooks.length === 0 && (
        <p className="bn-sys mt-10 text-center">
          A notebook is a workspace for one idea — pull together a few sources and start asking questions.
        </p>
      )}
    </main>
  );
}
