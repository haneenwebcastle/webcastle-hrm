import { queryOptions } from "@tanstack/react-query"

import { listRoleEmployeesQuery, listRolesQuery } from "@/app/dashboard/roles/actions"

export interface RolesListParams {
  search?: string
  page?: number
  limit?: number
  // Which company's roles to show a Super Admin — see roles-table.tsx and
  // lib/api.ts's listRoles. Undefined for a non-superadmin (the backend
  // ignores it and always uses their own company) and for a Super Admin
  // who's deliberately chosen "All Companies."
  companyId?: string
}

/**
 * Single source of truth for this feature's query keys — every `useQuery`
 * and every `invalidateQueries({ queryKey })` call goes through this, so a
 * mutation invalidating `roleKeys.all` reliably catches every list/detail
 * variant currently cached, no matter what params they were fetched with.
 */
export const roleKeys = {
  all: ["roles"] as const,
  lists: () => [...roleKeys.all, "list"] as const,
  list: (params: RolesListParams) => [...roleKeys.lists(), params] as const,
  employees: (roleId: string, page: number, companyId?: string) =>
    [...roleKeys.all, roleId, "employees", page, companyId] as const,
}

export const rolesListQueryOptions = (params: RolesListParams) =>
  queryOptions({
    queryKey: roleKeys.list(params),
    queryFn: () => listRolesQuery(params),
  })

export const roleEmployeesQueryOptions = (roleId: string, page: number, companyId?: string) =>
  queryOptions({
    queryKey: roleKeys.employees(roleId, page, companyId),
    queryFn: () => listRoleEmployeesQuery(roleId, page, companyId),
  })
