import { queryOptions } from "@tanstack/react-query"

import { listRoleUsersQuery, listRolesQuery } from "@/app/dashboard/roles/actions"

export interface RolesListParams {
  search?: string
  page?: number
  limit?: number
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
  users: (roleId: string, page: number) => [...roleKeys.all, roleId, "users", page] as const,
}

export const rolesListQueryOptions = (params: RolesListParams) =>
  queryOptions({
    queryKey: roleKeys.list(params),
    queryFn: () => listRolesQuery(params),
  })

export const roleUsersQueryOptions = (roleId: string, page: number) =>
  queryOptions({
    queryKey: roleKeys.users(roleId, page),
    queryFn: () => listRoleUsersQuery(roleId, page),
  })
