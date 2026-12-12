import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chunkDocument } from "../rag/chunker";

const isVercel = process.env.VERCEL === "1" || !!process.env.VERCEL;
const DB_FILE = isVercel ? "/tmp/mock_db.json" : path.join(process.cwd(), "mock_db.json");
const BASE64_PREFIX = "base64-";

type CookieLike = { name: string; value: string };

export function isMockMode(): boolean {
  return !process.env.NEXT_PUBLIC_SUPABASE_URL;
}

export function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is required when mock mode is disabled.");
  return url;
}

export function getSupabaseAnonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is required when Supabase is configured.");
  return key;
}

export function getSupabaseServiceRoleKey(): string | null {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || null;
}

function getSupabaseStorageKey(): string {
  const host = new URL(getSupabaseUrl()).hostname;
  const projectRef = host.split(".")[0];
  return `sb-${projectRef}-auth-token`;
}

function combineCookieChunks(cookieList: CookieLike[], storageKey: string): string | null {
  const direct = cookieList.find((cookie) => cookie.name === storageKey)?.value;
  if (direct) return direct;

  const chunks: string[] = [];
  for (let i = 0; i < 20; i += 1) {
    const value = cookieList.find((cookie) => cookie.name === `${storageKey}.${i}`)?.value;
    if (!value) break;
    chunks.push(value);
  }

  return chunks.length > 0 ? chunks.join("") : null;
}

function decodeSupabaseCookieValue(value: string): string {
  let decoded = value;
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Cookies from @supabase/ssr are often already decoded by Next.
  }

  if (!decoded.startsWith(BASE64_PREFIX)) return decoded;

  return Buffer.from(decoded.slice(BASE64_PREFIX.length), "base64url").toString("utf8");
}

export function getAccessTokenFromSupabaseCookies(cookieList: CookieLike[]): string | null {
  if (isMockMode()) return null;

  try {
    const rawSession = combineCookieChunks(cookieList, getSupabaseStorageKey());
    if (!rawSession) return null;

    const session = JSON.parse(decodeSupabaseCookieValue(rawSession));
    if (typeof session?.access_token === "string") return session.access_token;
    if (typeof session?.currentSession?.access_token === "string") {
      return session.currentSession.access_token;
    }
    if (Array.isArray(session) && typeof session[0] === "string") return session[0];
  } catch {
    return null;
  }

  return null;
}

export function getRequestAccessToken(): string | null {
  try {
    return getAccessTokenFromSupabaseCookies(cookies().getAll());
  } catch {
    return null;
  }
}

export function createSupabasePostgrestClient(accessToken?: string | null): SupabaseClient {
  return createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    global: accessToken
      ? {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      : undefined,
  });
}

export function createSupabaseServiceClient(): SupabaseClient {
  const serviceRoleKey = getSupabaseServiceRoleKey();
  if (!serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for service-role database access.");
  }

  return createClient(getSupabaseUrl(), serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

export function createSupabaseDatabaseClient(): SupabaseClient {
  const accessToken = getRequestAccessToken();
  if (accessToken) return createSupabasePostgrestClient(accessToken);

  const serviceRoleKey = getSupabaseServiceRoleKey();
  if (serviceRoleKey) return createSupabaseServiceClient();

  return createSupabasePostgrestClient();
}

let isSeeding = false;

async function seedMockDatabase() {
  if (isSeeding) return;
  isSeeding = true;
  try {
  const booksToSeed = [
    {
      title: "Alice's Adventures in Wonderland",
      url: "https://www.gutenberg.org/cache/epub/11/pg11.txt",
      mime: "text/plain",
      size: 174000,
      pages: 120
    },
    {
      title: "Frankenstein",
      url: "https://www.gutenberg.org/cache/epub/84/pg84.txt",
      mime: "text/plain",
      size: 440000,
      pages: 280
    },
    {
      title: "The Adventures of Sherlock Holmes",
      url: "https://www.gutenberg.org/cache/epub/1661/pg1661.txt",
      mime: "text/plain",
      size: 580000,
      pages: 350
    }
  ];

  const db = readMockDb();
  db.documents = db.documents || [];
  db.chunks = db.chunks || [];
  db.profiles = db.profiles || [];
  db.follows = db.follows || [];
  db.comments = db.comments || [];
  db.activity_events = db.activity_events || [];
  db.public_discovery_items = db.public_discovery_items || [];
  db.outputs = db.outputs || [];

  const mockUsers = [
    { id: "mock-user-uuid", email: "mock@example.com", display_name: "Me (Mock User)" },
    { id: "mock-user-1", email: "sarah@chen.net", display_name: "Sarah Chen" },
    { id: "mock-user-2", email: "liam@oconnor.io", display_name: "Liam O'Connor" },
    { id: "mock-user-3", email: "aisha@patel.co", display_name: "Aisha Patel" }
  ];

  for (const mu of mockUsers) {
    if (!db.profiles.some((p: any) => p.id === mu.id)) {
      db.profiles.push({
        id: mu.id,
        email: mu.email,
        display_name: mu.display_name,
        default_mode: "student",
        plan: "free",
        stripe_customer_id: "cus_mock123",
        created_at: new Date().toISOString()
      });
    }
  }

  for (let i = 0; i < booksToSeed.length; i++) {
    const book = booksToSeed[i];
    const docId = `seeded-doc-${i + 1}`;

    if (db.documents.some((d: any) => d.id === docId)) continue;

    try {
      const res = await fetch(book.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
      });
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const text = await res.text();

      const pages: { page: number; text: string }[] = [];
      const charsPerPage = 4000;
      let pageNum = 1;
      for (let j = 0; j < text.length; j += charsPerPage) {
        pages.push({
          page: pageNum++,
          text: text.slice(j, j + charsPerPage)
        });
      }

      const parsedDoc = {
        pages,
        pageCount: pages.length,
        wordCount: text.split(/\s+/).filter(Boolean).length
      };
      const chunks = chunkDocument(parsedDoc);

      db.documents.push({
        id: docId,
        owner: "mock-user-1",
        title: book.title,
        file_path: `mock-user-1/${docId}/${book.title.replace(/\s+/g, "_")}.txt`,
        mime_type: book.mime,
        byte_size: book.size,
        status: "ready",
        page_count: book.pages,
        source: "public_domain",
        is_public: true,
        created_at: new Date(Date.now() - (i + 1) * 86400000).toISOString()
      });

      db.public_discovery_items.push({
        id: `seeded-discovery-document-${i + 1}`,
        target_type: "document",
        target_id: docId,
        owner: "mock-user-1",
        title: book.title,
        description: null,
        source_count: 1,
        metadata: { source: "public_domain", mime_type: book.mime, page_count: book.pages },
        created_at: new Date(Date.now() - (i + 1) * 86400000).toISOString(),
        updated_at: new Date().toISOString()
      });

      for (const c of chunks) {
        db.chunks.push({
          id: `seeded-chunk-${i + 1}-${c.chunk_index}`,
          document_id: docId,
          owner: "mock-user-1",
          chunk_index: c.chunk_index,
          content: c.content,
          page: c.page,
          section: c.section,
          token_estimate: c.token_estimate,
          embedding: Array.from({ length: 1536 }, () => Math.random() - 0.5),
          created_at: new Date().toISOString()
        });
      }

      db.outputs.push({
        id: `seeded-out-${i + 1}`,
        owner: "mock-user-1",
        document_id: docId,
        kind: "summary",
        mode: "student",
        content: {
          summary: `This is the public domain classic book "${book.title}". It has been fully ingested, chunked, and parsed for study.`,
          takeaways: [
            "Seeded automatically from Project Gutenberg.",
            "Fully searchable via semantic meaning search.",
            "Includes pre-chunked segments for RAG retrieval.",
            "Available in the social catalog feed for cloning.",
            "Ready for study notes and quiz generation."
          ],
          key_terms: [
            { term: book.title.split(" ")[0] || "Book", definition: "A classic literary masterpiece." }
          ],
          actions: ["Ask questions in reader panel", "Generate video script", "Study flashcards"]
        },
        created_at: new Date().toISOString()
      });
    } catch (err) {
      console.error(`[SEED] Failed to seed ${book.title}`, err);
    }
  }

  if (db.activity_events.length === 0) {
    db.activity_events.push({
      id: "act-seeded-1",
      actor_id: "mock-user-1",
      verb: "share_document",
      target_type: "document",
      target_id: "seeded-doc-1",
      metadata: { title: "Alice's Adventures in Wonderland" },
      created_at: new Date(Date.now() - 3600000 * 2).toISOString()
    });

    db.activity_events.push({
      id: "act-seeded-2",
      actor_id: "mock-user-2",
      verb: "share_document",
      target_type: "document",
      target_id: "seeded-doc-2",
      metadata: { title: "Frankenstein" },
      created_at: new Date(Date.now() - 3600000 * 8).toISOString()
    });

    const commId = "seeded-comm-1";
    db.comments.push({
      id: commId,
      target_type: "document",
      target_id: "seeded-doc-2",
      author_id: "mock-user-3",
      body: "The AI summary here captures Mary Shelley's gothic subtexts beautifully! Very helpful study outline.",
      created_at: new Date(Date.now() - 3600000 * 4).toISOString()
    });

    db.activity_events.push({
      id: "act-seeded-3",
      actor_id: "mock-user-3",
      verb: "comment",
      target_type: "comment",
      target_id: commId,
      metadata: { target_id: "seeded-doc-2", target_type: "document", comment: "The AI summary here captures Mary Shelley's gothic subtexts beautifully! Very helpful study outline." },
      created_at: new Date(Date.now() - 3600000 * 4).toISOString()
    });
  }

  writeMockDb(db);
  } catch (err) {
    console.error("[SEED] Error in seedMockDatabase:", err);
  } finally {
    isSeeding = false;
  }
}

export function readMockDb(): any {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const initialDb = {
        profiles: [],
        documents: [],
        chunks: [],
        conversations: [],
        messages: [],
        outputs: [],
        usage_events: [],
        notebooks: [],
        notebook_sources: [],
        comments: [],
        follows: [],
        activity_events: [],
        public_discovery_items: []
      };
      fs.writeFileSync(DB_FILE, JSON.stringify(initialDb, null, 2));
      if (!isSeeding) {
        setTimeout(() => {
          seedMockDatabase();
        }, 100);
      }
      return initialDb;
    }


    const content = fs.readFileSync(DB_FILE, "utf-8");
    const db = JSON.parse(content);
    const tables = [
      "profiles",
      "documents",
      "chunks",
      "conversations",
      "messages",
      "outputs",
      "usage_events",
      "notebooks",
      "notebook_sources",
      "comments",
      "follows",
      "activity_events",
      "public_discovery_items"
    ];
    let changed = false;
    for (const table of tables) {
      if (!Array.isArray(db[table])) {
        db[table] = [];
        changed = true;
      }
    }
    if (changed) writeMockDb(db);
    if (!db.documents || db.documents.length === 0) {
      if (!isSeeding) {
        setTimeout(() => {
          seedMockDatabase();
        }, 100);
      }
    }
    return db;
  } catch (e) {
    return {
      profiles: [],
      documents: [],
      chunks: [],
      conversations: [],
      messages: [],
      outputs: [],
      usage_events: [],
      notebooks: [],
      notebook_sources: [],
      comments: [],
      follows: [],
      activity_events: [],
      public_discovery_items: []
    };
  }
}

export function writeMockDb(db: any) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  } catch (e) {
    console.error("Failed to write mock db", e);
  }
}

function getMockUserCookie(): string | null {
  try {
    const cookieStore = cookies();
    return cookieStore.get("sb-mock-user")?.value || null;
  } catch {
    return null;
  }
}

function setMockUserCookie(email: string) {
  try {
    const cookieStore = cookies();
    cookieStore.set("sb-mock-user", email, { path: "/", maxAge: 31536000 });
  } catch {
    // ignore
  }
}

function deleteMockUserCookie() {
  try {
    const cookieStore = cookies();
    cookieStore.set("sb-mock-user", "", { path: "/", maxAge: 0 });
  } catch {
    // ignore
  }
}

class MockQueryBuilder {
  private tableName: string;
  private filters: { col: string; val: any; op?: "eq" | "in" | "gte" | "gt" | "lte" | "lt" }[] = [];
  private orderCol: string = "";
  private orderDesc: boolean = false;
  private limitCount: number = 0;
  private isSingle: boolean = false;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private opData: any = null;

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  select(fields?: string) {
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push({ col, val, op: "eq" });
    return this;
  }

  in(col: string, vals: any[]) {
    this.filters.push({ col, val: vals, op: "in" });
    return this;
  }

  gte(col: string, val: any) {
    this.filters.push({ col, val, op: "gte" });
    return this;
  }

  gt(col: string, val: any) {
    this.filters.push({ col, val, op: "gt" });
    return this;
  }

  lte(col: string, val: any) {
    this.filters.push({ col, val, op: "lte" });
    return this;
  }

  lt(col: string, val: any) {
    this.filters.push({ col, val, op: "lt" });
    return this;
  }

  order(col: string, { ascending = true } = {}) {
    this.orderCol = col;
    this.orderDesc = !ascending;
    return this;
  }

  limit(n: number) {
    this.limitCount = n;
    return this;
  }

  single() {
    this.isSingle = true;
    return this;
  }

  /**
   * insert/update/delete are intentionally NOT async here — real
   * supabase-js returns a chainable (thenable) builder from these
   * calls so callers can do `.update(x).eq("id", y)` and `await` the
   * whole chain afterwards. We mirror that by recording the operation
   * and deferring execution to `then()`.
   */
  insert(data: any) {
    this.op = "insert";
    this.opData = data;
    return this;
  }

  update(data: any) {
    this.op = "update";
    this.opData = data;
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  private matches(row: any): boolean {
    return this.filters.every((f) => {
      const v = row[f.col];
      switch (f.op ?? "eq") {
        case "in":
          return Array.isArray(f.val) && f.val.includes(v);
        case "gte":
          return v >= f.val;
        case "gt":
          return v > f.val;
        case "lte":
          return v <= f.val;
        case "lt":
          return v < f.val;
        default:
          return v === f.val;
      }
    });
  }

  private async execute(): Promise<any> {
    const db = readMockDb();
    db[this.tableName] = db[this.tableName] || [];

    if (this.op === "insert") {
      const rows = Array.isArray(this.opData) ? this.opData : [this.opData];
      const inserted: any[] = [];
      for (const row of rows) {
        const newRow = {
          id: row.id || Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
          created_at: new Date().toISOString(),
          owner: row.owner || "mock-user-uuid",
          ...row
        };
        db[this.tableName].push(newRow);
        inserted.push(newRow);
      }
      writeMockDb(db);
      return { data: this.isSingle ? inserted[0] : inserted, error: null };
    }

    if (this.op === "update") {
      const tableData = db[this.tableName] || [];
      const updatedRows: any[] = [];
      for (const row of tableData) {
        if (this.matches(row)) {
          Object.assign(row, this.opData);
          updatedRows.push(row);
        }
      }
      writeMockDb(db);
      return { data: this.isSingle ? (updatedRows[0] ?? null) : updatedRows, error: null, count: updatedRows.length };
    }

    if (this.op === "delete") {
      const tableData = db[this.tableName] || [];
      const removed = tableData.filter((row: any) => this.matches(row));
      db[this.tableName] = tableData.filter((row: any) => !this.matches(row));
      writeMockDb(db);
      return { data: this.isSingle ? (removed[0] ?? null) : removed, error: null, count: removed.length };
    }

    // select
    let results = db[this.tableName] || [];

    if (this.filters.length > 0) {
      results = results.filter((row: any) => this.matches(row));
    }

    if (this.orderCol) {
      results = [...results].sort((a: any, b: any) => {
        const valA = a[this.orderCol];
        const valB = b[this.orderCol];
        if (valA < valB) return this.orderDesc ? 1 : -1;
        if (valA > valB) return this.orderDesc ? -1 : 1;
        return 0;
      });
    }

    if (this.limitCount > 0) {
      results = results.slice(0, this.limitCount);
    }

    const finalData = this.isSingle ? (results[0] ?? null) : results;
    return { data: finalData, error: null, count: results.length };
  }

  then(onfulfilled?: (value: any) => any, onrejected?: (reason: any) => any) {
    return this.execute().then(onfulfilled, onrejected);
  }
}

class MockAuth {
  async getUser() {
    const email = getMockUserCookie();
    if (!email) {
      return { data: { user: null }, error: null };
    }
    const db = readMockDb();
    let profile = db.profiles.find((p: any) => p.email === email);
    if (!profile) {
      profile = {
        id: "mock-user-uuid",
        email: email,
        display_name: email.split("@")[0],
        default_mode: "student",
        plan: "free",
        stripe_customer_id: "cus_mock123",
        uploads_used: 0,
        chats_used: 0,
        created_at: new Date().toISOString()
      };
      db.profiles.push(profile);
      writeMockDb(db);
    }

    return {
      data: {
        user: {
          id: profile.id,
          email: profile.email,
        }
      },
      error: null
    };
  }

  async getSession() {
    const email = getMockUserCookie();
    if (!email) {
      return { data: { session: null }, error: null };
    }
    return {
      data: {
        session: {
          user: {
            id: "mock-user-uuid",
            email: email,
          }
        }
      },
      error: null
    };
  }

  async signInWithOtp({ email }: { email: string }) {
    setMockUserCookie(email);
    return { data: {}, error: null };
  }

  async exchangeCodeForSession(code: string) {
    setMockUserCookie("mock@example.com");
    return { data: { session: {} }, error: null };
  }

  async signOut() {
    deleteMockUserCookie();
    return { error: null };
  }
}

export class MockSupabaseClient {
  auth = new MockAuth();

  from(table: string) {
    return new MockQueryBuilder(table);
  }

  async rpc(func: string, args: any) {
    return { data: [], error: null };
  }
}
