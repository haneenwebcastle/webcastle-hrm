import { queryOptions } from "@tanstack/react-query"

import { getRotatingShiftOptionsQuery, listRotatingShiftsQuery } from "@/app/dashboard/rotating-shifts/actions"

export interface RotatingShiftsListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const rotatingShiftKeys = {
  all: ["rotating-shifts"] as const,
  lists: () => [...rotatingShiftKeys.all, "list"] as const,
  list: (params: RotatingShiftsListParams) => [...rotatingShiftKeys.lists(), params] as const,
  options: (companyId?: string) => [...rotatingShiftKeys.all, "options", companyId] as const,
}

export const rotatingShiftsListQueryOptions = (params: RotatingShiftsListParams) =>
  queryOptions({
    queryKey: rotatingShiftKeys.list(params),
    queryFn: () => listRotatingShiftsQuery(params),
  })

export const rotatingShiftOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: rotatingShiftKeys.options(companyId),
    queryFn: () => getRotatingShiftOptionsQuery(companyId),
  })
