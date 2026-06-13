import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { getSTT } from "@/lib/adapters/stt";
import { logUsage } from "@/lib/usage";

export const maxDuration = 60;

/** POST multipart { audio } → { text }. Only used when STT_PROVIDER=whisper. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if ((process.env.STT_PROVIDER ?? "browser") === "browser") {
    return NextResponse.json(
      { error: "STT runs in the browser in this configuration." },
      { status: 400 }
    );
  }

  const form = await req.formData();
  const audio = form.get("audio") as File | null;
  if (!audio) return NextResponse.json({ error: "No audio." }, { status: 400 });

  const text = await getSTT().transcribe(
    Buffer.from(await audio.arrayBuffer()),
    audio.type || "audio/webm"
  );
  await logUsage(user.id, "stt");
  return NextResponse.json({ text });
}
