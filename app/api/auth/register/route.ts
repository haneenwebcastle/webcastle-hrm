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

interface RegisterResult {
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
 * Same BFF pattern as app/api/auth/login/route.ts. Backs the "Create test
 * account" flow on /login — see auth.service.ts's register (POST
 * /auth/register): a brand-new email/password account, auto-joined to
 * whichever company's Company.emailDomain matches the email's domain (same
 * auto-join loginWithGoogle already did — see that function's
 * matchingCompany block — register() didn't have it until this feature
 * needed disposable test emails to exercise domain-based provisioning
 * without owning a real Google account on that domain).
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    email?: string
    password?: string
    name?: string
  } | null

  if (!body?.email || !body?.password || !body?.name) {
    return NextResponse.json({ message: "Email, password, and name are required" }, { status: 400 })
  }

  try {
    const result = await apiFetch<RegisterResult>("/auth/register", {
      method: "POST",
      headers: clientMetaHeaders(request),
      body: JSON.stringify({ email: body.email, password: body.password, name: body.name }),
    })

    const response = NextResponse.json({ user: result.user })
    // Two-token model (risk R17) — see app/api/auth/login/route.ts's
    // identical comment.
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
    const message = error instanceof Error ? error.message : "Registration failed"
    return NextResponse.json({ message }, { status: statusCode })
  }
}
