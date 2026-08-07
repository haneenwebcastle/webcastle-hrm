import { NextResponse, type NextRequest } from "next/server"
import { apiFetch, ApiError } from "@/lib/api"
import { SESSION_COOKIE_NAME } from "@/lib/constants"
import type { AuthProvider, RoleSummary } from "@/lib/session"

interface LoginResult {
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
 * Same BFF pattern as app/api/auth/google/route.ts — the JWT the API returns
 * stays server-side in an httpOnly cookie, the browser only ever sees the
 * public user profile. This is the email/password counterpart: the backend
 * (auth.service.ts's login, mounted at POST /auth/login) has supported this
 * from the start, it just had no frontend entry point until now — Google
 * was the only sign-in path exposed on /login, which made testing
 * domain-based auto-join (Company.emailDomain) impossible without owning a
 * real Google Workspace account on that domain.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    email?: string
    password?: string
  } | null

  if (!body?.email || !body?.password) {
    return NextResponse.json({ message: "Email and password are required" }, { status: 400 })
  }

  try {
    const result = await apiFetch<LoginResult>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: body.email, password: body.password }),
    })

    const response = NextResponse.json({ user: result.user })
    response.cookies.set(SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    })
    return response
  } catch (error) {
    const statusCode = error instanceof ApiError ? error.statusCode : 502
    const message = error instanceof Error ? error.message : "Login failed"
    return NextResponse.json({ message }, { status: statusCode })
  }
}
