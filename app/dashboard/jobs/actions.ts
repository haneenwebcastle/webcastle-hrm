"use server"

import { listJobRuns, type JobRunStatus, type PaginatedJobRuns } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// See roles/actions.ts's top-of-file comment for the Server-Action-as-
// queryFn / throw-on-failure rationale. Read-only module — there is no
// mutation action here on purpose (jobs are enqueued by the system itself,
// never through this API — see job-run.routes.ts's doc comment).
//
// The manual "run birthday/anniversary check now" trigger (Super Admin UI
// button + this file's triggerAutomatedCommunicationsCheckAction) was
// removed once FR-9.1/9.2 was confirmed working end to end — see
// apis/src/jobs/automated-communications.routes.ts's POST /trigger, which
// is left in place (Super Admin only) as an ops escape hatch if a manual
// re-run is ever needed again; it's just no longer wired into this page.
export async function listJobRunsQuery(params: {
  queueName?: string
  status?: JobRunStatus
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedJobRuns> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listJobRuns(token, params)
}
