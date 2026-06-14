"use client";
import { useEffect, useState } from "react";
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
  }
];

export default function Billing() {
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("status");
    if (status === "success") setNotice("Stripe Checkout finished. Your Pro membership will activate after Stripe confirms the subscription.");
    if (status === "cancelled") setNotice("Checkout was cancelled. Your current plan is unchanged.");
  }, []);

  async function checkout() {
    setBusy("pro");
    setError("");
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product: "pro" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Unable to start checkout");
      if (json.url) location.href = json.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start checkout");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <Link href="/library" className="bn-sys">← library</Link>
      <h1 className="bn-book-text mt-3 text-4xl">Plans</h1>
      {notice && <p className="bn-sys mt-4 rounded-chip border border-hairline px-4 py-3">{notice}</p>}
      {error && <p className="bn-sys mt-4 rounded-chip border px-4 py-3 text-red-700">{error}</p>}

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {PLANS.map((p) => (
          <div key={p.id} className={`bn-polaroid p-6 pb-0 ${p.id === "pro" ? "bn-holo-edge" : ""}`}>
            <h2 className="bn-book-text text-2xl">{p.name}</h2>
            <p className="bn-sys mt-1">{p.price}</p>
            <ul className="mt-4 space-y-2 text-sm text-graphite">
              {p.features.map((f) => <li key={f}>· {f}</li>)}
            </ul>
            {p.id !== "free" && (
              <button
                onClick={checkout}
                disabled={!!busy}
                className="mt-5 w-full rounded-chip px-4 py-2.5 font-display font-semibold text-ink disabled:opacity-40"
                style={{ background: "var(--bn-prism)" }}
              >
                {busy === p.id ? "opening checkout…" : "Upgrade to Pro"}
              </button>
            )}
            <div className="bn-caption mt-5">{p.id}</div>
          </div>
        ))}
      </div>
    </main>
  );
}
