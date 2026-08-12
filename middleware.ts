import { NextResponse, type NextRequest } from "next/server"
import {
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  PROTECTED_PATH_PREFIXES,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
} from "@/lib/constants"

// Duplicated from lib/api.ts's own API_BASE_URL (same env var, same
// fallback) rather than imported — that module also imports next/headers's
// cookies() (see its tryRefreshAccessToken) for the reactive Server
// Action/Route Handler-side refresh, and pulling that into this
// Edge-runtime file isn't necessary here (middleware talks to
// request.cookies/NextResponse.cookies directly, a different API) and adds
// an untested edge-bundling risk for no benefit. Kept in sync by hand.
const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:4000/api/v1"

// How far ahead of the JWT's real `exp` to treat it as "already expired" for
// the purposes of proactively refreshing — avoids a request landing at the
// API a few seconds after middleware decided the token still had life left.
const REFRESH_BUFFER_SECONDS = 60

/**
 * Decodes a JWT's `exp` claim WITHOUT verifying its signature. That's fine
 * here — this is purely a "should we bother proactively refreshing"
 * heuristic, not a security decision (same spirit as the pre-existing
 * cookie-*presence*-only gate this file already used before the refresh
 * feature existed, see the module doc comment below): a forged/garbage
 * `exp` just means this middleware either refreshes unnecessarily (harmless
 * — cheap extra round trip) or fails to and lets a stale-looking token
 * through to the API, which independently verifies the signature and
 * rejects it for real if it's actually invalid.
 */
function decodeJwtExpSeconds(token: string): number | null {
  try {
    const payload = token.split(".")[1]
    if (!payload) return null
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/")
    const json = atob(base64)
    const decoded = JSON.parse(json) as { exp?: number }
    return typeof decoded.exp === "number" ? decoded.exp : null
  } catch {
    return null
  }
}

function needsProactiveRefresh(accessToken: string | undefined): boolean {
  if (!accessToken) return true
  const exp = decodeJwtExpSeconds(accessToken)
  if (exp === null) return true
  return exp * 1000 < Date.now() + REFRESH_BUFFER_SECONDS * 1000
}

function setAuthCookies(
  response: NextResponse,
  tokens: { accessToken: string; refreshToken: string }
) {
  const base = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  }
  response.cookies.set(SESSION_COOKIE_NAME, tokens.accessToken, {
    ...base,
    maxAge: ACCESS_TOKEN_MAX_AGE_SECONDS,
  })
  response.cookies.set(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    ...base,
    maxAge: REFRESH_TOKEN_MAX_AGE_SECONDS,
  })
}

/**
 * Edge-safe route gate: redirects based on session *cookie presence* only,
 * not on a verified session. This is a UX shortcut (skip the flash of a
 * protected page before bouncing to /login) — it is NOT the security
 * boundary. The API independently verifies the JWT on every request
 * (see apis/sahayi-api's `authenticate` middleware), and getCurrentUser()
 * (lib/session.ts) does a real check for Server Components that need one.
 *
 * New in the two-token overhaul (risk R17): a *proactive* access-token
 * refresh for protected paths, run here rather than only reactively inside
 * apiFetch (lib/api.ts's tryRefreshAccessToken). The access token now
 * expires in 15 minutes (was 1 day, see apis/src/config/env.ts's
 * ACCESS_TOKEN_EXPIRES_IN) — without a proactive check somewhere, a plain
 * Server Component render (app/dashboard/layout.tsx's getCurrentUser(),
 * which cannot itself write cookies — a Server Component render is not a
 * Server Action or Route Handler, see tryRefreshAccessToken's doc comment)
 * would treat an expired-but-still-refreshable session as "signed out" the
 * instant the access token's 15 minutes were up, logging every user out on
 * their next page load/navigation. Middleware is the one place in this app
 * that both runs before every request AND can legally mutate cookies for
 * the *current* request (via `request.cookies.set` + `NextResponse.next({
 * request })`, which forwards the updated Cookie header down to the Server
 * Component render behind it) as well as the response sent back to the
 * browser — so proactive refresh lives here. apiFetch's reactive
 * refresh-and-retry is the second line of defense for whatever slips past
 * this (clock skew, a request in flight when the token crosses its expiry).
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isProtectedPath = PROTECTED_PATH_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  )

  let accessToken = request.cookies.get(SESSION_COOKIE_NAME)?.value
  const refreshToken = request.cookies.get(REFRESH_COOKIE_NAME)?.value
  let rotated: { accessToken: string; refreshToken: string } | null = null

  if (isProtectedPath && refreshToken && needsProactiveRefresh(accessToken)) {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      })
      const body = (await res.json().catch(() => null)) as
        | { success: boolean; data?: { accessToken: string; refreshToken: string } }
        | null
      if (res.ok && body?.success && body.data) {
        rotated = body.data
        accessToken = body.data.accessToken
      }
      // A failed refresh (expired/revoked refresh token, or the API being
      // unreachable) just falls through — the stale/missing access token
      // cookie is left as-is, and the hasSessionCookie check below (plus
      // the API's own 401s once the request actually reaches a Server
      // Component/Action) send the user to /login, same as before this
      // feature existed.
    } catch {
      // Network error reaching the API — fail open here (unlike the API's
      // own fail-closed revocation check in auth.middleware.ts): this is a
      // UX nicety, not the security boundary, so a transient network blip
      // shouldn't force a logout. Worst case the request proceeds with a
      // stale access token and gets a real 401 from the API itself.
    }
  }

  const hasSessionCookie = Boolean(accessToken)

  if (isProtectedPath && !hasSessionCookie) {
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("next", pathname)
    return NextResponse.redirect(loginUrl)
  }

  if (pathname === "/login" && hasSessionCookie) {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  if (rotated) {
    // Forward the rotated cookies onto the *current* request too (not just
    // the response) — this is what lets the Server Component render behind
    // this middleware invocation see the fresh access token via its own
    // `cookies()` read, instead of only benefiting the *next* request.
    request.cookies.set(SESSION_COOKIE_NAME, rotated.accessToken)
    request.cookies.set(REFRESH_COOKIE_NAME, rotated.refreshToken)
    const response = NextResponse.next({ request: { headers: request.headers } })
    setAuthCookies(response, rotated)
    return response
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/login"],
}
