import { queryOptions } from "@tanstack/react-query"

import { getTeamLeaveCalendarQuery } from "@/app/dashboard/leave-calendar/actions"

export interface TeamLeaveCalendarParams {
  departmentId?: string
  month?: number
  year?: number
  companyId?: string
}

export const leaveCalendarKeys = {
  all: ["leave-calendar"] as const,
  entries: (params: TeamLeaveCalendarParams) => [...leaveCalendarKeys.all, params] as const,
}

export const teamLeaveCalendarQueryOptions = (params: TeamLeaveCalendarParams) =>
  queryOptions({
    queryKey: leaveCalendarKeys.entries(params),
    queryFn: () => getTeamLeaveCalendarQuery(params),
  })
