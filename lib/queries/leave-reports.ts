import { queryOptions } from "@tanstack/react-query"

import { getLeaveBalanceSummaryQuery, getLeaveUsageSummaryQuery } from "@/app/dashboard/leave-reports/actions"

export interface LeaveBalanceSummaryParams {
  departmentId?: string
  leaveYear?: number
  companyId?: string
}

export interface LeaveUsageSummaryParams {
  departmentId?: string
  fromDate?: string
  toDate?: string
  companyId?: string
}

export const leaveReportKeys = {
  all: ["leave-reports"] as const,
  balanceSummary: (params: LeaveBalanceSummaryParams) => [...leaveReportKeys.all, "balance-summary", params] as const,
  usageSummary: (params: LeaveUsageSummaryParams) => [...leaveReportKeys.all, "usage-summary", params] as const,
}

export const leaveBalanceSummaryQueryOptions = (params: LeaveBalanceSummaryParams) =>
  queryOptions({
    queryKey: leaveReportKeys.balanceSummary(params),
    queryFn: () => getLeaveBalanceSummaryQuery(params),
  })

export const leaveUsageSummaryQueryOptions = (params: LeaveUsageSummaryParams) =>
  queryOptions({
    queryKey: leaveReportKeys.usageSummary(params),
    queryFn: () => getLeaveUsageSummaryQuery(params),
  })
