import { NextRequest, NextResponse } from "next/server"
import { API_BASE_URL } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

/**
 * Proxies GET /employee-documents/:id/download from the Express API.
 *
 * Every other read in this app goes through a Server Action (lib/api.ts's
 * apiFetch, called from app/dashboard/employees/actions.ts) because the
 * response is JSON the Server Component/Action can just return. A document
 * download is different: the response is an arbitrary binary file stream
 * (PDF/image/Word doc), and the *browser* needs to receive it directly (as
 * a normal navigation/`<a href>` download, so the browser's own "Save As" /
 * download-manager behavior applies) — a Server Action can't hand back a
 * raw byte stream to trigger that. This Next.js Route Handler is the
 * standard fix: it's a real URL the browser can navigate to, which
 * attaches the session token (from the httpOnly cookie, unreachable from
 * client JS) and forwards the company-scoping header, then streams the
 * API's response straight back through.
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

  const upstream = await fetch(`${API_BASE_URL}/employee-documents/${id}/download`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
    cache: "no-store",
  })

  if (!upstream.ok || !upstream.body) {
    // The API's error envelope is JSON on failure (same ApiEnvelope shape as
    // every other endpoint) — pass its status through, body best-effort.
    const message = await upstream.text().catch(() => "Failed to download document")
    return NextResponse.json({ success: false, message }, { status: upstream.status || 502 })
  }

  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") ?? "application/octet-stream",
      "Content-Disposition": upstream.headers.get("Content-Disposition") ?? "attachment",
    },
  })
}
