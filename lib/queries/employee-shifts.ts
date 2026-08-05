import { queryOptions } from "@tanstack/react-query"

import { getEmployeeShiftOptionsQuery, listEmployeeShiftsQuery } from "@/app/dashboard/employee-shifts/actions"

export interface EmployeeShiftsListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const employeeShiftKeys = {
  all: ["employee-shifts"] as const,
  lists: () => [...employeeShiftKeys.all, "list"] as const,
  list: (params: EmployeeShiftsListParams) => [...employeeShiftKeys.lists(), params] as const,
  options: (companyId?: string) => [...employeeShiftKeys.all, "options", companyId] as const,
}

export const employeeShiftsListQueryOptions = (params: EmployeeShiftsListParams) =>
  queryOptions({
    queryKey: employeeShiftKeys.list(params),
    queryFn: () => listEmployeeShiftsQuery(params),
  })

export const employeeShiftOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: employeeShiftKeys.options(companyId),
    queryFn: () => getEmployeeShiftOptionsQuery(companyId),
  })
