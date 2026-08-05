import { queryOptions } from "@tanstack/react-query"

import { getEmployeeTagOptionsQuery, listEmployeeTagsQuery } from "@/app/dashboard/employee-tags/actions"

export interface EmployeeTagsListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const employeeTagKeys = {
  all: ["employee-tags"] as const,
  lists: () => [...employeeTagKeys.all, "list"] as const,
  list: (params: EmployeeTagsListParams) => [...employeeTagKeys.lists(), params] as const,
  options: (companyId?: string) => [...employeeTagKeys.all, "options", companyId] as const,
}

export const employeeTagsListQueryOptions = (params: EmployeeTagsListParams) =>
  queryOptions({
    queryKey: employeeTagKeys.list(params),
    queryFn: () => listEmployeeTagsQuery(params),
  })

export const employeeTagOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: employeeTagKeys.options(companyId),
    queryFn: () => getEmployeeTagOptionsQuery(companyId),
  })
