import { queryOptions } from "@tanstack/react-query"

import {
  getAttendanceMonthlySummaryQuery,
  getTodayAttendanceQuery,
  listAttendanceQuery,
} from "@/app/dashboard/attendance/actions"
import type { AttendanceStatus } from "@/lib/api"

export interface AttendanceListParams {
  companyId?: string
  membershipId?: string
  from?: string
  to?: string
  status?: AttendanceStatus
  page?: number
  limit?: number
}

export interface AttendanceSummaryParams {
  companyId?: string
  membershipId?: string
  yearMonth: string
}

export const attendanceKeys = {
  all: ["attendance"] as const,
  today: (companyId?: string) => [...attendanceKeys.all, "today", companyId] as const,
  lists: () => [...attendanceKeys.all, "list"] as const,
  list: (params: AttendanceListParams) => [...attendanceKeys.lists(), params] as const,
  summaries: () => [...attendanceKeys.all, "summary"] as const,
  summary: (params: AttendanceSummaryParams) => [...attendanceKeys.summaries(), params] as const,
}

export const todayAttendanceQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: attendanceKeys.today(companyId),
    queryFn: () => getTodayAttendanceQuery(companyId),
  })

export const attendanceListQueryOptions = (params: AttendanceListParams) =>
  queryOptions({
    queryKey: attendanceKeys.list(params),
    queryFn: () => listAttendanceQuery(params),
  })

export const attendanceMonthlySummaryQueryOptions = (params: AttendanceSummaryParams) =>
  queryOptions({
    queryKey: attendanceKeys.summary(params),
    queryFn: () => getAttendanceMonthlySummaryQuery(params),
  })
