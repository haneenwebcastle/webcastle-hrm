"use server"

import { listAuditLog, type PaginatedAuditLog } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// See roles/actions.ts's top-of-file comment for the Server-Action-as-
// queryFn / throw-on-failure rationale. Read-only module — there is no
// mutation action here on purpose (see audit-log.routes.ts: no POST/PATCH/
// DELETE exists on the API either).
export async function listAuditLogQuery(params: {
  companyId?: string
  entityType?: string
  entityId?: string
  page?: number
  limit?: number
}): Promise<PaginatedAuditLog> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listAuditLog(token, params)
}
