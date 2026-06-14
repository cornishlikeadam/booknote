import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { getTTS } from "@/lib/adapters/tts";
import { logUsage } from "@/lib/usage";

export const maxDuration = 60;

/**
 * POST { text, speaker?, voice? } → mp3 bytes, or 204 when TTS_PROVIDER=none
 * (client falls back to browser speechSynthesis — free tier).
 */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { text, speaker, voice } = await req.json();
  if (!text?.trim()) return NextResponse.json({ error: "No text." }, { status: 400 });

  const audio = await getTTS().speak(text.slice(0, 4096), { speaker, voice });
  if (!audio) return new Response(null, { status: 204 }); // browser-voice mode

  await logUsage(user.id, "tts", Math.ceil(text.length / 4));
  return new Response(audio, { headers: { "Content-Type": "audio/mpeg" } });
}
