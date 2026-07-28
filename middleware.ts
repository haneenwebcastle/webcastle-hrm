import { NextResponse, type NextRequest } from "next/server"
import { PROTECTED_PATH_PREFIXES, SESSION_COOKIE_NAME } from "@/lib/constants"

/**
 * Edge-safe route gate: redirects based on session *cookie presence* only,
 * not on a verified session. This is a UX shortcut (skip the flash of a
 * protected page before bouncing to /login) — it is NOT the security
 * boundary. The API independently verifies the JWT on every request
 * (see apis/sahayi-api's `authenticate` middleware), and getCurrentUser()
 * (lib/session.ts) does a real check for Server Components that need one.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const hasSessionCookie = Boolean(
    request.cookies.get(SESSION_COOKIE_NAME)?.value
  )

  const isProtectedPath = PROTECTED_PATH_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  )

  if (isProtectedPath && !hasSessionCookie) {
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("next", pathname)
    return NextResponse.redirect(loginUrl)
  }

  if (pathname === "/login" && hasSessionCookie) {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/login"],
}
