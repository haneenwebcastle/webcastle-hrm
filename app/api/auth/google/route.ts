import { NextResponse, type NextRequest } from "next/server"
import { apiFetch, ApiError } from "@/lib/api"
import { clientMetaHeaders } from "@/lib/client-meta"
import {
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
} from "@/lib/constants"
import type { AuthProvider, RoleSummary } from "@/lib/session"

interface GoogleAuthResult {
  accessToken: string
  refreshToken: string
  user: {
    id: string
    email: string
    name: string
    provider: AuthProvider
    avatarUrl: string | null
    companyId: string | null
    createdAt: string
    role: RoleSummary | null
    isSuperAdmin: boolean
    permissions: string[]
  }
}

/**
 * BFF endpoint the browser talks to instead of the Express API directly.
 * Forwards the Google ID token server-side, then stores the JWT the API
 * returns in an httpOnly cookie — client-side JS (including this route's own
 * caller) never sees the token itself, only the public user profile.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    idToken?: string
  } | null

  if (!body?.idToken) {
    return NextResponse.json(
      { message: "Missing Google ID token" },
      { status: 400 }
    )
  }

  try {
    const result = await apiFetch<GoogleAuthResult>("/auth/google", {
      method: "POST",
      headers: clientMetaHeaders(request),
      body: JSON.stringify({ idToken: body.idToken }),
    })

    const response = NextResponse.json({ user: result.user })
    // Two-token model (risk R17) — see login/route.ts's identical comment.
    response.cookies.set(SESSION_COOKIE_NAME, result.accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ACCESS_TOKEN_MAX_AGE_SECONDS,
    })
    response.cookies.set(REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_TOKEN_MAX_AGE_SECONDS,
    })
    return response
  } catch (error) {
    const statusCode = error instanceof ApiError ? error.statusCode : 502
    const message =
      error instanceof Error ? error.message : "Google sign-in failed"
    return NextResponse.json({ message }, { status: statusCode })
  }
}
