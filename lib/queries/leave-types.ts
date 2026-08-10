import { queryOptions } from "@tanstack/react-query"

import { getLeaveTypeOptionsQuery, listLeaveTypesQuery } from "@/app/dashboard/leave-types/actions"

export interface LeaveTypesListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const leaveTypeKeys = {
  all: ["leave-types"] as const,
  lists: () => [...leaveTypeKeys.all, "list"] as const,
  list: (params: LeaveTypesListParams) => [...leaveTypeKeys.lists(), params] as const,
  options: (companyId?: string) => [...leaveTypeKeys.all, "options", companyId] as const,
}

export const leaveTypesListQueryOptions = (params: LeaveTypesListParams) =>
  queryOptions({
    queryKey: leaveTypeKeys.list(params),
    queryFn: () => listLeaveTypesQuery(params),
  })

export const leaveTypeOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: leaveTypeKeys.options(companyId),
    queryFn: () => getLeaveTypeOptionsQuery(companyId),
  })
