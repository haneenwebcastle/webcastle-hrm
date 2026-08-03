import { queryOptions } from "@tanstack/react-query"

import { getEmployeeGroupOptionsQuery, listEmployeeGroupsQuery } from "@/app/dashboard/employee-groups/actions"

export interface EmployeeGroupsListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const employeeGroupKeys = {
  all: ["employee-groups"] as const,
  lists: () => [...employeeGroupKeys.all, "list"] as const,
  list: (params: EmployeeGroupsListParams) => [...employeeGroupKeys.lists(), params] as const,
  options: (companyId?: string) => [...employeeGroupKeys.all, "options", companyId] as const,
}

export const employeeGroupsListQueryOptions = (params: EmployeeGroupsListParams) =>
  queryOptions({
    queryKey: employeeGroupKeys.list(params),
    queryFn: () => listEmployeeGroupsQuery(params),
  })

export const employeeGroupOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: employeeGroupKeys.options(companyId),
    queryFn: () => getEmployeeGroupOptionsQuery(companyId),
  })
