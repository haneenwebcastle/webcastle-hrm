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
    // Every other feature's mutation hooks invalidate their own module's
    // query keys (see e.g. work-type-form-dialog.tsx) — but the audit log is
    // written to by every mutating action in the entire app (documents, bank
    // reveals, settings, shifts, work types, etc.), and it isn't practical or
    // scalable to make every one of those dozens of call sites also
    // invalidate auditLogKeys.all just in case this page happens to be open
    // (that's the same "chase every write site" trap the Redis cache bug
    // above was — a coarse fix at the read boundary is more robust). Instead,
    // treat this view as always-stale: staleTime 0 + refetchOnMount "always"
    // forces a fresh fetch every time this page is navigated to or
    // remounted, so it always reflects whatever the most recent write was
    // from anywhere in the app, without depending on that writer knowing
    // this page exists.
    staleTime: 0,
    refetchOnMount: "always",
  })
