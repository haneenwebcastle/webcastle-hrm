import { queryOptions } from "@tanstack/react-query"

import { listAuditLogQuery } from "@/app/dashboard/audit-log/actions"

export interface AuditLogListParams {
  companyId?: string
  entityType?: string
  entityId?: string
  page?: number
  limit?: number
}

export const auditLogKeys = {
  all: ["audit-log"] as const,
  lists: () => [...auditLogKeys.all, "list"] as const,
  list: (params: AuditLogListParams) => [...auditLogKeys.lists(), params] as const,
}

export const auditLogListQueryOptions = (params: AuditLogListParams) =>
  queryOptions({
    queryKey: auditLogKeys.list(params),
    queryFn: () => listAuditLogQuery(params),
  })
