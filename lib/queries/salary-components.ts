import { queryOptions } from "@tanstack/react-query"

import type { SalaryComponentType } from "@/lib/api"
import {
  getSalaryComponentOptionsQuery,
  listSalaryComponentsQuery,
} from "@/app/dashboard/salary-components/actions"

export interface SalaryComponentsListParams {
  search?: string
  companyId?: string
  type?: SalaryComponentType
  page?: number
  limit?: number
}

export const salaryComponentKeys = {
  all: ["salary-components"] as const,
  lists: () => [...salaryComponentKeys.all, "list"] as const,
  list: (params: SalaryComponentsListParams) => [...salaryComponentKeys.lists(), params] as const,
  options: (companyId?: string) => [...salaryComponentKeys.all, "options", companyId] as const,
}

export const salaryComponentsListQueryOptions = (params: SalaryComponentsListParams) =>
  queryOptions({
    queryKey: salaryComponentKeys.list(params),
    queryFn: () => listSalaryComponentsQuery(params),
  })

export const salaryComponentOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: salaryComponentKeys.options(companyId),
    queryFn: () => getSalaryComponentOptionsQuery(companyId),
  })
