import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { apiFetch, ApiError, type RoleSummary } from "@/lib/api";
import { SESSION_COOKIE_NAME } from "@/lib/constants";
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie";

export type { RoleSummary };
export type AuthProvider = "local" | "google";

export interface SessionMembership {
  companyId: string;
  companyName: string;
  roleId: string | null;
  roleName: string | null;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  provider: AuthProvider;
  avatarUrl: string | null;
  createdAt: string;
  // Resolved server-side (see apis/src/modules/employee/employee.service.ts's
  // attachAuthContext) for the active company (from the X-Company-Id header,
  // below) — `role` is null and `permissions` is `[]` when no company
  // resolved (no header sent and the employee has 0 or >1 active
  // memberships), which is a valid, deliberately supported state, not an
  // error.
  role: RoleSummary | null;
  isSuperAdmin: boolean;
  permissions: string[];
  // Every active company this employee belongs to — lets the frontend tell
  // "0 / exactly 1 / more than 1" companies apart. The full multi-company
  // switcher UI is separate, later work (task #78); this is just the data.
  memberships: SessionMembership[];
  // The company this response actually resolved to acting on — `null` means
  // "All Companies"/unscoped. Was previously computed server-side and
  // silently dropped before reaching here; see attachAuthContext's doc
  // comment in employee.service.ts for the full story.
  companyId: string | null;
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
export const getCurrentUser = cache(async function getCurrentUser(
  companyIdOverride?: string
): Promise<SessionUser | null> {
  const token = await getSessionToken();
  if (!token) return null;

  try {
    // Same X-Company-Id header every other server-side call already sources
    // from this cookie (see lib/company-cookie.ts) — lets /auth/me resolve
    // role/permissions for whichever company the sidebar switcher (or an
    // auto-selected single membership) currently points at.
    //
    // `companyIdOverride` lets a caller ask for a *different* company than
    // whatever's in the cookie without first writing to it — used by
    // app/dashboard/layout.tsx to re-resolve permissions for a non-Super-Admin
    // employee's first-ever membership on their very first page load, before
    // any cookie exists (a Server Component render can't set cookies itself,
    // so it re-fetches with an explicit header instead — see that file for
    // the full story).
    const companyId = companyIdOverride ?? (await getSelectedCompanyIdFromCookies());
    return await apiFetch<SessionUser>("/auth/me", {
      headers: {
        Authorization: `Bearer ${token}`,
        ...(companyId ? { "X-Company-Id": companyId } : {}),
      },
    });
  } catch (error) {
    if (error instanceof ApiError) return null;
    // Network/5xx against the API — fail closed (treat as signed out)
    // rather than let an unexpected error crash the page render.
    return null;
  }
});
