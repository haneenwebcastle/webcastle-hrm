import { queryOptions } from "@tanstack/react-query"

import {
  getDepartmentOptionsQuery,
  getDepartmentTreeQuery,
  listDepartmentsQuery,
} from "@/app/dashboard/departments/actions"

export interface DepartmentsListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const departmentKeys = {
  all: ["departments"] as const,
  lists: () => [...departmentKeys.all, "list"] as const,
  list: (params: DepartmentsListParams) => [...departmentKeys.lists(), params] as const,
  tree: (companyId?: string) => [...departmentKeys.all, "tree", companyId] as const,
  options: (companyId?: string) => [...departmentKeys.all, "options", companyId] as const,
}

export const departmentsListQueryOptions = (params: DepartmentsListParams) =>
  queryOptions({
    queryKey: departmentKeys.list(params),
    queryFn: () => listDepartmentsQuery(params),
  })

export const departmentTreeQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: departmentKeys.tree(companyId),
    queryFn: () => getDepartmentTreeQuery(companyId),
  })

export const departmentOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: departmentKeys.options(companyId),
    queryFn: () => getDepartmentOptionsQuery(companyId),
  })
