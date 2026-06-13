import { createClient } from "@supabase/supabase-js";
import { isMockMode, MockSupabaseClient } from "./mockDbServer";


/** Service-role client. SERVER ONLY. Bypasses RLS — use for webhooks/ingest workers. */
export function supabaseAdmin() {
  if (isMockMode()) {
    return new MockSupabaseClient() as any;
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}

