import "server-only";
import { cookies } from "next/headers";
import { apiFetch, ApiError, type RoleSummary } from "@/lib/api";
import { SESSION_COOKIE_NAME } from "@/lib/constants";

export type { RoleSummary };
export type AuthProvider = "local" | "google";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  provider: AuthProvider;
  avatarUrl: string | null;
  companyId: string | null;
  createdAt: string;
  // Resolved server-side (see apis/src/modules/user/user.service.ts's
  // attachAuthContext) — `role` is null and `permissions` is `[]` for a
  // user nobody has assigned a role to yet, which is a valid, deliberately
  // supported state, not an error.
  role: RoleSummary | null;
  isSuperAdmin: boolean;
  permissions: string[];
}

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

/**
 * Resolves the signed-in user for the current request by calling the API's
 * `/auth/me` with the JWT from the session cookie — never trusts the cookie
 * value alone, since a Server Component render is exactly the place we can
 * afford the round trip to actually verify it. Returns `null` for "signed
 * out" and for "cookie present but token invalid/expired" alike; callers
 * that need to distinguish those don't currently exist, so this keeps the
 * call site simple (`if (!user) redirect("/login")`).
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await apiFetch<SessionUser>("/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (error) {
    if (error instanceof ApiError) return null;
    // Network/5xx against the API — fail closed (treat as signed out)
    // rather than let an unexpected error crash the page render.
    return null;
  }
}
