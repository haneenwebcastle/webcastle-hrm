import { NextRequest, NextResponse } from "next/server"
import { API_BASE_URL } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

/**
 * Proxies GET /payroll-runs/:runId/payslips/:membershipId from the Express
 * API — a binary PDF, not JSON, so it needs the same Route Handler proxy
 * pattern as app/api/employee-documents/[id]/download/route.ts (see that
 * file's header comment for the full "why a Server Action can't do this"
 * rationale). 409s from the API (run not yet "released") pass through as
 * JSON same as any other error.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; membershipId: string }> }
) {
  const token = await getSessionToken()
  if (!token) {
    return NextResponse.json({ success: false, message: "Not signed in" }, { status: 401 })
  }

  const { id, membershipId } = await params
  const companyId = request.nextUrl.searchParams.get("companyId") ?? undefined

  const upstream = await fetch(`${API_BASE_URL}/payroll-runs/${id}/payslips/${membershipId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
    cache: "no-store",
  })

  if (!upstream.ok || !upstream.body) {
    const message = await upstream.text().catch(() => "Failed to download payslip")
    return NextResponse.json({ success: false, message }, { status: upstream.status || 502 })
  }

  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") ?? "application/pdf",
      "Content-Disposition": upstream.headers.get("Content-Disposition") ?? "attachment",
    },
  })
}
