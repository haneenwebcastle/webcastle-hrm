import { NextRequest, NextResponse } from "next/server"
import { API_BASE_URL } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

/**
 * Proxies GET /attendance/report from the Express API — same rationale as
 * app/api/employee-documents/[id]/download/route.ts: the response is a raw
 * CSV file (Content-Type: text/csv, Content-Disposition: attachment), and
 * the browser needs to receive it directly as a download, which a Server
 * Action can't hand back. This Route Handler attaches the session token
 * from the httpOnly cookie (unreachable from client JS) and streams the
 * API's response straight back through.
 */
export async function GET(request: NextRequest) {
  const token = await getSessionToken()
  if (!token) {
    return NextResponse.json({ success: false, message: "Not signed in" }, { status: 401 })
  }

  const search = request.nextUrl.searchParams
  const companyId = search.get("companyId") ?? undefined
  const qs = search.toString()

  const upstream = await fetch(`${API_BASE_URL}/attendance/report${qs ? `?${qs}` : ""}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
    cache: "no-store",
  })

  if (!upstream.ok || !upstream.body) {
    const message = await upstream.text().catch(() => "Failed to download attendance report")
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
