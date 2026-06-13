import fs from "fs";
import path from "path";
import { cookies } from "next/headers";

const DB_FILE = path.join(process.cwd(), "mock_db.json");

export function isMockMode(): boolean {
  return !process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.MOCK === "true";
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
        notebook_sources: []
      };
      fs.writeFileSync(DB_FILE, JSON.stringify(initialDb, null, 2));
      return initialDb;
    }
    const content = fs.readFileSync(DB_FILE, "utf-8");
    return JSON.parse(content);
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
      notebook_sources: []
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
  private filters: { col: string; val: any }[] = [];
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
    this.filters.push({ col, val });
    return this;
  }

  in(col: string, vals: any[]) {
    this.filters.push({ col, val: vals });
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
      if (Array.isArray(f.val)) return f.val.includes(row[f.col]);
      return row[f.col] === f.val;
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
