"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function Login() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const supabase = supabaseBrowser();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${location.origin}/auth/callback` },
    });
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="bn-polaroid p-8 pb-0">
        <p className="bn-sys mb-4">[AUTH] magic link sign-in</p>
        <h1 className="bn-book-text text-3xl">Open your library</h1>
        {sent ? (
          <p className="mt-4 text-graphite">
            Check your email — your sign-in link is on the way.
          </p>
        ) : (
          <form onSubmit={sendLink} className="mt-6 space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-chip border border-hairline bg-card px-4 py-3 outline-none focus:shadow-halo"
            />
            <button
              className="w-full rounded-chip px-4 py-3 font-display font-semibold text-ink"
              style={{ background: "var(--bn-prism)" }}
            >
              Send sign-in link
            </button>
            {error && <p className="bn-sys" style={{ color: "var(--bn-alert)" }}>{error}</p>}
          </form>
        )}
        <div className="bn-caption mt-6">supabase.auth · no passwords</div>
      </div>
    </main>
  );
}
