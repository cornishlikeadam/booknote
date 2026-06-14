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

    let fileBuffer: Buffer;
    let fileName: string;
    let fileType: string;
    let fileSize: number;

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const { url } = await req.json();
      if (!url) return NextResponse.json({ error: "No URL received." }, { status: 400 });

      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch URL: ${res.statusText}`);
      const arrayBuffer = await res.arrayBuffer();
      fileBuffer = Buffer.from(arrayBuffer);
      fileSize = fileBuffer.length;
      fileType = res.headers.get("content-type") || "application/pdf";

      const parts = new URL(url).pathname.split("/");
      fileName = parts[parts.length - 1] || "imported_document.pdf";
      if (!fileName.includes(".")) {
        fileName += ".pdf";
      }
    } else {
      const form = await req.formData();
      const file = form.get("file") as File | null;
      if (!file) return NextResponse.json({ error: "No file received." }, { status: 400 });
      if (file.size > MAX_BYTES)
        return NextResponse.json({ error: "File exceeds the 50 MB limit." }, { status: 400 });
      fileBuffer = Buffer.from(await file.arrayBuffer());
      fileSize = file.size;
      fileType = file.type;
      fileName = file.name;
    }

    const ext = "." + (fileName.split(".").pop() ?? "").toLowerCase();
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
        title: fileName.replace(/\.[^.]+$/, ""),
        file_path: "",
        mime_type: fileType,
        byte_size: fileSize,
        status: "uploaded",
      })
      .select()
      .single();
    if (error || !doc) throw new Error(error?.message ?? "insert failed");

    const path = `${user.id}/${doc.id}/${fileName}`;
    await getStorage().upload(path, fileBuffer, fileType);
    await db.from("documents").update({ file_path: path }).eq("id", doc.id);


    return NextResponse.json({ documentId: doc.id });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Upload failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
