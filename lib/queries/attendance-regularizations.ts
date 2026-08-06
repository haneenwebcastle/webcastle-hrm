import { queryOptions } from "@tanstack/react-query"

import { listRegularizationRequestsQuery } from "@/app/dashboard/attendance/actions"
import type { AttendanceRegularizationStatus } from "@/lib/api"

export interface AttendanceRegularizationsListParams {
  companyId?: string
  membershipId?: string
  status?: AttendanceRegularizationStatus
  page?: number
  limit?: number
}

export const attendanceRegularizationKeys = {
  all: ["attendance-regularizations"] as const,
  lists: () => [...attendanceRegularizationKeys.all, "list"] as const,
  list: (params: AttendanceRegularizationsListParams) =>
    [...attendanceRegularizationKeys.lists(), params] as const,
}

export const attendanceRegularizationsListQueryOptions = (params: AttendanceRegularizationsListParams) =>
  queryOptions({
    queryKey: attendanceRegularizationKeys.list(params),
    queryFn: () => listRegularizationRequestsQuery(params),
  })
