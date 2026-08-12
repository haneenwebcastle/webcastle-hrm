import type { NextRequest } from "next/server"

/**
 * These auth BFF route handlers (app/api/auth/login|google|register) call
 * the backend API server-side — the backend would otherwise only ever see
 * the Next.js server's own User-Agent ("node") and IP, not the real
 * browser/device that's signing in, since the backend's `/auth/*` endpoints
 * are never called directly by the browser. Forward the real values via
 * custom headers so the "My Sessions" page (see
 * app/dashboard/my-sessions/) shows something meaningful instead of "node"
 * for every session. Display-only on the backend (see
 * apis/src/modules/auth/auth.controller.ts's requestMeta) — never used for
 * any security decision, so being spoofable here is harmless.
 */
export function clientMetaHeaders(request: NextRequest): HeadersInit {
  const userAgent = request.headers.get("user-agent")
  const forwardedFor = request.headers.get("x-forwarded-for")
  const ip = forwardedFor?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? undefined

  const headers: Record<string, string> = {}
  if (userAgent) headers["X-Client-User-Agent"] = userAgent
  if (ip) headers["X-Client-Ip"] = ip
  return headers
}
