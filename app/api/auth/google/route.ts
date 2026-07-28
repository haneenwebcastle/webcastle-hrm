import { NextResponse, type NextRequest } from "next/server"
import { apiFetch, ApiError } from "@/lib/api"
import { SESSION_COOKIE_NAME } from "@/lib/constants"
import type { AuthProvider, RoleSummary } from "@/lib/session"

interface GoogleAuthResult {
  token: string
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
      body: JSON.stringify({ idToken: body.idToken }),
    })

    const response = NextResponse.json({ user: result.user })
    response.cookies.set(SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      // Matches the API's default JWT_EXPIRES_IN (1d) closely enough for
      // cookie garbage collection — the JWT's own `exp` claim is what the
      // API actually enforces, this is just so the cookie doesn't outlive it.
      maxAge: 60 * 60 * 24,
    })
    return response
  } catch (error) {
    const statusCode = error instanceof ApiError ? error.statusCode : 502
    const message =
      error instanceof Error ? error.message : "Google sign-in failed"
    return NextResponse.json({ message }, { status: statusCode })
  }
}
