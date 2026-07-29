import { queryOptions } from "@tanstack/react-query"

import { getUserEffectivePermissionsQuery, listUsersQuery } from "@/app/dashboard/users/actions"

export interface UsersListParams {
  search?: string
  roleId?: string
  // Only ever has an effect for a Super Admin — see listUsers in
  // apis/src/modules/user/user.service.ts. Included in the key like every
  // other filter param: switching company via the sidebar is just a param
  // change from this hook's point of view, no special-casing needed.
  companyId?: string
  page?: number
  limit?: number
}

export const userKeys = {
  all: ["users"] as const,
  lists: () => [...userKeys.all, "list"] as const,
  list: (params: UsersListParams) => [...userKeys.lists(), params] as const,
  effectivePermissions: (userId: string) => [...userKeys.all, userId, "effective-permissions"] as const,
}

export const usersListQueryOptions = (params: UsersListParams) =>
  queryOptions({
    queryKey: userKeys.list(params),
    queryFn: () => listUsersQuery(params),
  })

export const userEffectivePermissionsQueryOptions = (userId: string) =>
  queryOptions({
    queryKey: userKeys.effectivePermissions(userId),
    queryFn: () => getUserEffectivePermissionsQuery(userId),
  })
