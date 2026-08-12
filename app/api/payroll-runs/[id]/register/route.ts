import { NextRequest, NextResponse } from "next/server"
import { API_BASE_URL } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

/**
 * Proxies GET /payroll-runs/:runId/register (the payroll register CSV
 * export) from the Express API — binary, not JSON, same Route Handler proxy
 * pattern as app/api/employee-documents/[id]/download/route.ts. 409 from the
 * API (run is "draft") passes through as JSON same as any other error.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = await getSessionToken()
  if (!token) {
    return NextResponse.json({ success: false, message: "Not signed in" }, { status: 401 })
  }

  const { id } = await params
  const companyId = request.nextUrl.searchParams.get("companyId") ?? undefined

  const upstream = await fetch(`${API_BASE_URL}/payroll-runs/${id}/register`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
    cache: "no-store",
  })

  if (!upstream.ok || !upstream.body) {
    const message = await upstream.text().catch(() => "Failed to download payroll register")
    return NextResponse.json({ success: false, message }, { status: upstream.status || 502 })
  }

  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") ?? "text/csv",
      "Content-Disposition": upstream.headers.get("Content-Disposition") ?? "attachment",
    },
  })
}
