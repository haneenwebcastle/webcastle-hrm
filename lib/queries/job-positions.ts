import { queryOptions } from "@tanstack/react-query"

import { getJobPositionOptionsQuery, listJobPositionsQuery } from "@/app/dashboard/job-positions/actions"

export interface JobPositionsListParams {
  search?: string
  isActive?: boolean
  departmentId?: string
  companyId?: string
  page?: number
  limit?: number
}

export const jobPositionKeys = {
  all: ["job-positions"] as const,
  lists: () => [...jobPositionKeys.all, "list"] as const,
  list: (params: JobPositionsListParams) => [...jobPositionKeys.lists(), params] as const,
  options: (companyId?: string, departmentId?: string) =>
    [...jobPositionKeys.all, "options", companyId, departmentId] as const,
}

export const jobPositionsListQueryOptions = (params: JobPositionsListParams) =>
  queryOptions({
    queryKey: jobPositionKeys.list(params),
    queryFn: () => listJobPositionsQuery(params),
  })

export const jobPositionOptionsQueryOptions = (companyId?: string, departmentId?: string) =>
  queryOptions({
    queryKey: jobPositionKeys.options(companyId, departmentId),
    queryFn: () => getJobPositionOptionsQuery(companyId, departmentId),
  })
