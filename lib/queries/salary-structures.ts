import { queryOptions } from "@tanstack/react-query"

import {
  getSalaryStructureOptionsQuery,
  listSalaryStructuresQuery,
} from "@/app/dashboard/salary-structures/actions"

export interface SalaryStructuresListParams {
  search?: string
  companyId?: string
  page?: number
  limit?: number
}

export const salaryStructureKeys = {
  all: ["salary-structures"] as const,
  lists: () => [...salaryStructureKeys.all, "list"] as const,
  list: (params: SalaryStructuresListParams) => [...salaryStructureKeys.lists(), params] as const,
  options: (companyId?: string) => [...salaryStructureKeys.all, "options", companyId] as const,
}

export const salaryStructuresListQueryOptions = (params: SalaryStructuresListParams) =>
  queryOptions({
    queryKey: salaryStructureKeys.list(params),
    queryFn: () => listSalaryStructuresQuery(params),
  })

export const salaryStructureOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: salaryStructureKeys.options(companyId),
    queryFn: () => getSalaryStructureOptionsQuery(companyId),
  })
