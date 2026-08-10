import { queryOptions } from "@tanstack/react-query"

import { listLeaveApplicationsQuery } from "@/app/dashboard/leave-applications/actions"
import type { LeaveApplicationStatus } from "@/lib/api"

export interface LeaveApplicationsListParams {
  membershipId?: string
  leaveTypeId?: string
  status?: LeaveApplicationStatus
  companyId?: string
  page?: number
  limit?: number
}

export const leaveApplicationKeys = {
  all: ["leave-applications"] as const,
  lists: () => [...leaveApplicationKeys.all, "list"] as const,
  list: (params: LeaveApplicationsListParams) => [...leaveApplicationKeys.lists(), params] as const,
}

export const leaveApplicationsListQueryOptions = (params: LeaveApplicationsListParams) =>
  queryOptions({
    queryKey: leaveApplicationKeys.list(params),
    queryFn: () => listLeaveApplicationsQuery(params),
  })
