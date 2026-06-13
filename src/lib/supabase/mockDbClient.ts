export function isMockMode(): boolean {
  return !process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.MOCK === "true";
}

function getMockUserCookie(): string | null {
  if (typeof window !== "undefined") {
    const match = document.cookie.match(/(^|;)\s*sb-mock-user\s*=\s*([^;]+)/);
    return match ? decodeURIComponent(match[2]) : null;
  }
  return null;
}

function setMockUserCookie(email: string) {
  if (typeof window !== "undefined") {
    document.cookie = `sb-mock-user=${encodeURIComponent(email)}; path=/; max-age=31536000`;
  }
}

function deleteMockUserCookie() {
  if (typeof window !== "undefined") {
    document.cookie = "sb-mock-user=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  }
}

class MockAuth {
  async getUser() {
    const email = getMockUserCookie();
    if (!email) {
      return { data: { user: null }, error: null };
    }
    return {
      data: {
        user: {
          id: "mock-user-uuid",
          email: email,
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
    if (typeof window !== "undefined") {
      window.location.href = `/auth/callback?code=mock-code`;
    }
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
    return {
      select: () => this,
      eq: () => this,
      in: () => this,
      order: () => this,
      limit: () => this,
      single: () => this,
      insert: async () => ({ data: null, error: null }),
      update: async () => ({ data: null, error: null }),
      delete: async () => ({ data: null, error: null }),
      then: (resolve: any) => resolve({ data: [], error: null })
    };
  }

  async rpc() {
    return { data: [], error: null };
  }
}
