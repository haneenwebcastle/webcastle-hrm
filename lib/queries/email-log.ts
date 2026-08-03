import { queryOptions } from "@tanstack/react-query"

import { listEmailLogQuery } from "@/app/dashboard/email-log/actions"
import type { EmailLogStatus } from "@/lib/api"

export interface EmailLogListParams {
  companyId?: string
  status?: EmailLogStatus
  templateType?: string
  page?: number
  limit?: number
}

export const emailLogKeys = {
  all: ["email-log"] as const,
  lists: () => [...emailLogKeys.all, "list"] as const,
  list: (params: EmailLogListParams) => [...emailLogKeys.lists(), params] as const,
}

export const emailLogListQueryOptions = (params: EmailLogListParams) =>
  queryOptions({
    queryKey: emailLogKeys.list(params),
    queryFn: () => listEmailLogQuery(params),
  })
