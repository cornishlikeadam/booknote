import Link from "next/link";

const CARDS = [
  { title: "Ask", body: "Grounded answers from your own books and files — every claim cited to its page." },
  { title: "Search", body: "Search by meaning across your whole library, not just keywords." },
  { title: "Listen", body: "Hear summaries, scripts, and passages read aloud." },
];

export default function Landing() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-20">
      <p className="bn-sys mb-6">[BOOK.NOTE] private library intelligence</p>
      <h1 className="bn-book-text max-w-2xl text-5xl leading-tight">
        Your documents,
        <br />
        <span
          className="bg-clip-text text-transparent"
          style={{ backgroundImage: "var(--bn-prism)" }}
        >
          finally conversational.
        </span>
      </h1>
      <p className="mt-6 max-w-xl text-lg text-graphite">
        Upload books, PDFs, scans, and notes. Ask questions, search ideas, and turn
        any source into study notes, scripts, or narration — without the answers ever
        leaving your sources.
      </p>

      <Link
        href="/login"
        className="bn-holo-edge mt-10 inline-block rounded-chip bg-card px-8 py-4 font-display font-semibold shadow-polaroid hover:shadow-lift"
      >
        Upload and ask →
      </Link>

      <div className="mt-20 grid gap-6 sm:grid-cols-3">
        {CARDS.map((c) => (
          <div key={c.title} className="bn-polaroid p-6 pb-0">
            <h2 className="bn-book-text text-2xl">{c.title}</h2>
            <p className="mt-2 text-sm text-graphite">{c.body}</p>
            <div className="bn-caption mt-4">{c.title.toLowerCase()}.mode</div>
          </div>
        ))}
      </div>
    </main>
  );
}
