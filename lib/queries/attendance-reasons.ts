import { queryOptions } from "@tanstack/react-query"

import {
  getAttendanceReasonOptionsQuery,
  listAttendanceReasonsQuery,
} from "@/app/dashboard/attendance-reasons/actions"
import type { AttendanceReasonTrigger } from "@/lib/api"

export interface AttendanceReasonsListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const attendanceReasonKeys = {
  all: ["attendance-reasons"] as const,
  lists: () => [...attendanceReasonKeys.all, "list"] as const,
  list: (params: AttendanceReasonsListParams) => [...attendanceReasonKeys.lists(), params] as const,
  options: (companyId?: string, trigger?: AttendanceReasonTrigger) =>
    [...attendanceReasonKeys.all, "options", companyId, trigger] as const,
}

export const attendanceReasonsListQueryOptions = (params: AttendanceReasonsListParams) =>
  queryOptions({
    queryKey: attendanceReasonKeys.list(params),
    queryFn: () => listAttendanceReasonsQuery(params),
  })

export const attendanceReasonOptionsQueryOptions = (companyId?: string, trigger?: AttendanceReasonTrigger) =>
  queryOptions({
    queryKey: attendanceReasonKeys.options(companyId, trigger),
    queryFn: () => getAttendanceReasonOptionsQuery(companyId, trigger),
  })
