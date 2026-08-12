import { queryOptions } from "@tanstack/react-query"

import { listPayrollRunHistoryQuery } from "@/app/dashboard/payroll-history/actions"

export interface PayrollHistoryParams {
  companyId?: string
  fromYearMonth?: string
  toYearMonth?: string
}

export const payrollHistoryKeys = {
  all: ["payroll-history"] as const,
  list: (params: PayrollHistoryParams) => [...payrollHistoryKeys.all, params] as const,
}

export const payrollHistoryQueryOptions = (params: PayrollHistoryParams) =>
  queryOptions({
    queryKey: payrollHistoryKeys.list(params),
    queryFn: () => listPayrollRunHistoryQuery(params),
  })
