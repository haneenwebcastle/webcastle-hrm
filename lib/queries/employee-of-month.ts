import { queryOptions } from "@tanstack/react-query"

import { listEmployeeOfMonthQuery } from "@/app/dashboard/employee-of-month/actions"

export interface EmployeeOfMonthListParams {
  companyId?: string
  page?: number
  limit?: number
}

export const employeeOfMonthKeys = {
  all: ["employee-of-month"] as const,
  lists: () => [...employeeOfMonthKeys.all, "list"] as const,
  list: (params: EmployeeOfMonthListParams) => [...employeeOfMonthKeys.lists(), params] as const,
}

export const employeeOfMonthListQueryOptions = (params: EmployeeOfMonthListParams) =>
  queryOptions({
    queryKey: employeeOfMonthKeys.list(params),
    queryFn: () => listEmployeeOfMonthQuery(params),
  })
