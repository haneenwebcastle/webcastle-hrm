import { queryOptions } from "@tanstack/react-query"

import {
  getRotatingWorkTypeOptionsQuery,
  listRotatingWorkTypesQuery,
} from "@/app/dashboard/rotating-work-types/actions"

export interface RotatingWorkTypesListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const rotatingWorkTypeKeys = {
  all: ["rotating-work-types"] as const,
  lists: () => [...rotatingWorkTypeKeys.all, "list"] as const,
  list: (params: RotatingWorkTypesListParams) => [...rotatingWorkTypeKeys.lists(), params] as const,
  options: (companyId?: string) => [...rotatingWorkTypeKeys.all, "options", companyId] as const,
}

export const rotatingWorkTypesListQueryOptions = (params: RotatingWorkTypesListParams) =>
  queryOptions({
    queryKey: rotatingWorkTypeKeys.list(params),
    queryFn: () => listRotatingWorkTypesQuery(params),
  })

export const rotatingWorkTypeOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: rotatingWorkTypeKeys.options(companyId),
    queryFn: () => getRotatingWorkTypeOptionsQuery(companyId),
  })
