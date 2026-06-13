import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getStorage } from "@/lib/adapters/storage";
import { checkUploadAllowed } from "@/lib/usage";

export const maxDuration = 60;

const ALLOWED = [".pdf", ".docx", ".txt", ".md", ".epub"];
const MAX_BYTES = 50 * 1024 * 1024;

/** POST multipart/form-data { file } → creates document row + stores original. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload." }, { status: 401 });

  try {
    await checkUploadAllowed(user.id);

    const form = await req.formData();
    const file = form.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "No file received." }, { status: 400 });
    if (file.size > MAX_BYTES)
      return NextResponse.json({ error: "File exceeds the 50 MB limit." }, { status: 400 });

    const ext = "." + (file.name.split(".").pop() ?? "").toLowerCase();
    if (!ALLOWED.includes(ext))
      return NextResponse.json(
        { error: `Unsupported type. Allowed: ${ALLOWED.join(", ")}` },
        { status: 400 }
      );

    const db = supabaseAdmin();
    const { data: doc, error } = await db
      .from("documents")
      .insert({
        owner: user.id,
        title: file.name.replace(/\.[^.]+$/, ""),
        file_path: "",
        mime_type: file.type,
        byte_size: file.size,
        status: "uploaded",
      })
      .select()
      .single();
    if (error || !doc) throw new Error(error?.message ?? "insert failed");

    const path = `${user.id}/${doc.id}/${file.name}`;
    await getStorage().upload(path, Buffer.from(await file.arrayBuffer()), file.type);
    await db.from("documents").update({ file_path: path }).eq("id", doc.id);

    return NextResponse.json({ documentId: doc.id });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Upload failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
