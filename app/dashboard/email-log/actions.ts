"use server"

import { listEmailLog, type EmailLogStatus, type PaginatedEmailLogs } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// Read-only module — every row is written internally by whatever sent the
// email (a test-send today, an automated job or ad-hoc mail later), never
// created/edited through this API. See email-log.routes.ts's doc comment.
export async function listEmailLogQuery(params: {
  companyId?: string
  status?: EmailLogStatus
  templateType?: string
  page?: number
  limit?: number
}): Promise<PaginatedEmailLogs> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEmailLog(token, params)
}
