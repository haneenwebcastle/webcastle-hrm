import { queryOptions } from "@tanstack/react-query"

import { getWorkTypeOptionsQuery, listWorkTypesQuery } from "@/app/dashboard/work-types/actions"

export interface WorkTypesListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const workTypeKeys = {
  all: ["work-types"] as const,
  lists: () => [...workTypeKeys.all, "list"] as const,
  list: (params: WorkTypesListParams) => [...workTypeKeys.lists(), params] as const,
  options: (companyId?: string) => [...workTypeKeys.all, "options", companyId] as const,
}

export const workTypesListQueryOptions = (params: WorkTypesListParams) =>
  queryOptions({
    queryKey: workTypeKeys.list(params),
    queryFn: () => listWorkTypesQuery(params),
  })

export const workTypeOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: workTypeKeys.options(companyId),
    queryFn: () => getWorkTypeOptionsQuery(companyId),
  })
