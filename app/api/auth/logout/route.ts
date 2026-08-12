import { NextResponse, type NextRequest } from "next/server"
import { API_BASE_URL } from "@/lib/api"
import { REFRESH_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/constants"
import { COMPANY_COOKIE_NAME } from "@/lib/constants/company-cookie"

/**
 * Unlike before the two-token overhaul, logout now has a real server-side
 * effect to trigger: POST /auth/logout revokes the Session row the current
 * access token's `jti` belongs to and blacklists that jti immediately (see
 * apis/src/modules/session/session.service.ts's logoutCurrentSession) —
 * without this call, the access token would otherwise keep working for the
 * rest of its (now short, but non-zero) remaining lifetime, and — more
 * importantly — the refresh token would remain valid indefinitely, letting
 * anyone who captured it silently mint fresh sessions after the user
 * "logged out" client-side.
 *
 * Best-effort: this is called with whatever access token cookie is
 * currently on the request, which may already be expired/invalid (e.g. the
 * user was idle past 15 minutes and never triggered a refresh before
 * clicking Log out) — a failure here must never block clearing the local
 * cookies, since the alternative is a user who clicks "Log out" and stays
 * stuck signed in on this device.
 */
export async function POST(request: NextRequest) {
  const accessToken = request.cookies.get(SESSION_COOKIE_NAME)?.value

  if (accessToken) {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    } catch {
      // Network error / already-invalid token / already-revoked session —
      // fine, see the doc comment above. The session will simply expire
      // (or was already gone) server-side; worst case is a harmless
      // still-live-until-expiry token that nothing but this device ever had.
    }
  }

  const response = NextResponse.json({ success: true })
  response.cookies.delete(SESSION_COOKIE_NAME)
  response.cookies.delete(REFRESH_COOKIE_NAME)
  // Not a security-sensitive cookie (see lib/company-cookie.ts), but clearing
  // it on logout avoids a stale "this admin was scoped to Company X" default
  // leaking into whichever user signs in next on the same browser/machine.
  response.cookies.delete(COMPANY_COOKIE_NAME)
  return response
}
