import { queryOptions } from "@tanstack/react-query"

import {
  getPayrollRunQuery,
  listPayrollRunsQuery,
  listPayslipsQuery,
} from "@/app/dashboard/payroll-runs/actions"
import type { PayrollRunStatus } from "@/lib/api"

export interface PayrollRunsListParams {
  companyId?: string
  status?: PayrollRunStatus
  yearMonth?: string
  page?: number
  limit?: number
}

export const payrollRunKeys = {
  all: ["payroll-runs"] as const,
  lists: () => [...payrollRunKeys.all, "list"] as const,
  list: (params: PayrollRunsListParams) => [...payrollRunKeys.lists(), params] as const,
  details: () => [...payrollRunKeys.all, "detail"] as const,
  detail: (id: string, companyId?: string) => [...payrollRunKeys.details(), id, companyId] as const,
  payslips: (runId: string, companyId?: string) =>
    [...payrollRunKeys.all, "payslips", runId, companyId] as const,
}

export const payrollRunsListQueryOptions = (params: PayrollRunsListParams) =>
  queryOptions({
    queryKey: payrollRunKeys.list(params),
    queryFn: () => listPayrollRunsQuery(params),
  })

export const payrollRunQueryOptions = (id: string, companyId?: string) =>
  queryOptions({
    queryKey: payrollRunKeys.detail(id, companyId),
    queryFn: () => getPayrollRunQuery(id, companyId),
  })

// Only ever enabled once the run is "released" — see payroll-run-payslips-tab.tsx,
// the backend 409s a listPayslips call for any earlier status.
export const payslipsListQueryOptions = (runId: string, companyId?: string) =>
  queryOptions({
    queryKey: payrollRunKeys.payslips(runId, companyId),
    queryFn: () => listPayslipsQuery(runId, companyId),
  })
