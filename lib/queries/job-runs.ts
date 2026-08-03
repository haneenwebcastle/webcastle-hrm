import { queryOptions } from "@tanstack/react-query"

import { listJobRunsQuery } from "@/app/dashboard/jobs/actions"
import type { JobRunStatus } from "@/lib/api"

export interface JobRunsListParams {
  queueName?: string
  status?: JobRunStatus
  companyId?: string
  page?: number
  limit?: number
}

export const jobRunKeys = {
  all: ["job-runs"] as const,
  lists: () => [...jobRunKeys.all, "list"] as const,
  list: (params: JobRunsListParams) => [...jobRunKeys.lists(), params] as const,
}

export const jobRunsListQueryOptions = (params: JobRunsListParams) =>
  queryOptions({
    queryKey: jobRunKeys.list(params),
    queryFn: () => listJobRunsQuery(params),
  })
