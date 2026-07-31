import { queryOptions } from "@tanstack/react-query"

import { getJobRoleOptionsQuery, listJobRolesQuery } from "@/app/dashboard/job-roles/actions"

export interface JobRolesListParams {
  search?: string
  isActive?: boolean
  jobPositionId?: string
  companyId?: string
  page?: number
  limit?: number
}

export const jobRoleKeys = {
  all: ["job-roles"] as const,
  lists: () => [...jobRoleKeys.all, "list"] as const,
  list: (params: JobRolesListParams) => [...jobRoleKeys.lists(), params] as const,
  options: (companyId?: string, jobPositionId?: string) =>
    [...jobRoleKeys.all, "options", companyId, jobPositionId] as const,
}

export const jobRolesListQueryOptions = (params: JobRolesListParams) =>
  queryOptions({
    queryKey: jobRoleKeys.list(params),
    queryFn: () => listJobRolesQuery(params),
  })

export const jobRoleOptionsQueryOptions = (companyId?: string, jobPositionId?: string) =>
  queryOptions({
    queryKey: jobRoleKeys.options(companyId, jobPositionId),
    queryFn: () => getJobRoleOptionsQuery(companyId, jobPositionId),
  })
