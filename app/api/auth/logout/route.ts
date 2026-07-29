import { NextResponse } from "next/server"
import { SESSION_COOKIE_NAME } from "@/lib/constants"
import { COMPANY_COOKIE_NAME } from "@/lib/constants/company-cookie"

export async function POST() {
  const response = NextResponse.json({ success: true })
  response.cookies.delete(SESSION_COOKIE_NAME)
  // Not a security-sensitive cookie (see lib/company-cookie.ts), but clearing
  // it on logout avoids a stale "this admin was scoped to Company X" default
  // leaking into whichever user signs in next on the same browser/machine.
  response.cookies.delete(COMPANY_COOKIE_NAME)
  return response
}
