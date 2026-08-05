import { queryOptions } from "@tanstack/react-query"

import { getEmployeeTypeOptionsQuery, listEmployeeTypesQuery } from "@/app/dashboard/employee-types/actions"

export interface EmployeeTypesListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const employeeTypeKeys = {
  all: ["employee-types"] as const,
  lists: () => [...employeeTypeKeys.all, "list"] as const,
  list: (params: EmployeeTypesListParams) => [...employeeTypeKeys.lists(), params] as const,
  options: (companyId?: string) => [...employeeTypeKeys.all, "options", companyId] as const,
}

export const employeeTypesListQueryOptions = (params: EmployeeTypesListParams) =>
  queryOptions({
    queryKey: employeeTypeKeys.list(params),
    queryFn: () => listEmployeeTypesQuery(params),
  })

export const employeeTypeOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: employeeTypeKeys.options(companyId),
    queryFn: () => getEmployeeTypeOptionsQuery(companyId),
  })
