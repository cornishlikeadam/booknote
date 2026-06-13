import { supabaseAdmin } from "@/lib/supabase/admin";
import type { StorageAdapter } from "./index";

const BUCKET = "documents";

export const supabaseStorage: StorageAdapter = {
  async upload(path, file, contentType) {
    const { error } = await supabaseAdmin()
      .storage.from(BUCKET)
      .upload(path, file, { contentType, upsert: true });
    if (error) throw new Error(`upload failed: ${error.message}`);
  },

  async download(path) {
    const { data, error } = await supabaseAdmin().storage.from(BUCKET).download(path);
    if (error || !data) throw new Error(`download failed: ${error?.message}`);
    return Buffer.from(await data.arrayBuffer());
  },

  async signedUrl(path, expiresInSeconds = 3600) {
    const { data, error } = await supabaseAdmin()
      .storage.from(BUCKET)
      .createSignedUrl(path, expiresInSeconds);
    if (error || !data) throw new Error(`signed url failed: ${error?.message}`);
    return data.signedUrl;
  },
};
