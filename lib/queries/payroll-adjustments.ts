import { queryOptions } from "@tanstack/react-query"

import { listPayrollAdjustmentsQuery } from "@/app/dashboard/payroll-runs/actions"

export interface PayrollAdjustmentsListParams {
  companyId?: string
  membershipId?: string
  yearMonth?: string
  page?: number
  limit?: number
}

export const payrollAdjustmentKeys = {
  all: ["payroll-adjustments"] as const,
  lists: () => [...payrollAdjustmentKeys.all, "list"] as const,
  list: (params: PayrollAdjustmentsListParams) => [...payrollAdjustmentKeys.lists(), params] as const,
}

export const payrollAdjustmentsListQueryOptions = (params: PayrollAdjustmentsListParams) =>
  queryOptions({
    queryKey: payrollAdjustmentKeys.list(params),
    queryFn: () => listPayrollAdjustmentsQuery(params),
  })
