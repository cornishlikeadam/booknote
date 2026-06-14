import {
  createSupabaseDatabaseClient,
  createSupabaseServiceClient,
  isMockMode,
  MockSupabaseClient,
} from "./mockDbServer";


/** Server database client. User requests are bound to the Supabase JWT so RLS is enforced. */
export function supabaseAdmin() {
  if (isMockMode()) {
    return new MockSupabaseClient() as any;
  }
  return createSupabaseDatabaseClient();
}

/** Explicit service-role client. SERVER ONLY. Bypasses RLS for webhooks/background jobs. */
export function supabaseServiceRole() {
  if (isMockMode()) {
    return new MockSupabaseClient() as any;
  }
  return createSupabaseServiceClient();
}
