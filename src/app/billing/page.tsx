"use client";
import { useState } from "react";
import Link from "next/link";

const PLANS = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    features: ["5 documents", "25 chats / day", "Browser voice", "Semantic search"],
  },
  {
    id: "pro",
    name: "Pro",
    price: "$12 / mo",
    features: ["500 documents", "1,000 chats / day", "Premium narration", "All tailored outputs", "Exports"],
  },
  {
    id: "creator_pack",
    name: "Creator Pack",
    price: "one-time add-on",
    features: ["Script mode", "Narration prep", "Content repurposing exports"],
  },
];

export default function Billing() {
  const [busy, setBusy] = useState("");

  async function checkout(product: string) {
    setBusy(product);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product }),
      });
      const json = await res.json();
      if (json.url) location.href = json.url;
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <Link href="/library" className="bn-sys">← library</Link>
      <h1 className="bn-book-text mt-3 text-4xl">Plans & packs</h1>

      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {PLANS.map((p) => (
          <div key={p.id} className={`bn-polaroid p-6 pb-0 ${p.id === "pro" ? "bn-holo-edge" : ""}`}>
            <h2 className="bn-book-text text-2xl">{p.name}</h2>
            <p className="bn-sys mt-1">{p.price}</p>
            <ul className="mt-4 space-y-2 text-sm text-graphite">
              {p.features.map((f) => <li key={f}>· {f}</li>)}
            </ul>
            {p.id !== "free" && (
              <button
                onClick={() => checkout(p.id)}
                disabled={!!busy}
                className="mt-5 w-full rounded-chip px-4 py-2.5 font-display font-semibold text-ink disabled:opacity-40"
                style={{ background: "var(--bn-prism)" }}
              >
                {busy === p.id ? "opening checkout…" : p.id === "pro" ? "Upgrade" : "Add pack"}
              </button>
            )}
            <div className="bn-caption mt-5">{p.id}</div>
          </div>
        ))}
      </div>
    </main>
  );
}
