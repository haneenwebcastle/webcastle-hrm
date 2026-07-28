import { queryOptions } from "@tanstack/react-query"

import { listModulesQuery, listPermissionsGroupedQuery } from "@/app/dashboard/permissions/actions"

/**
 * Single source of truth for permission-catalog query keys. Deliberately
 * shared across features: the Roles permission picker and the Users
 * direct-permissions picker both read `permissionKeys.grouped()` too, so a
 * permission create/edit/delete on the Permissions page invalidates every
 * one of those pickers as well, via the one shared QueryClient.
 */
export const permissionKeys = {
  all: ["permissions"] as const,
  grouped: () => [...permissionKeys.all, "grouped"] as const,
  modules: () => [...permissionKeys.all, "modules"] as const,
}

export const permissionsGroupedQueryOptions = () =>
  queryOptions({
    queryKey: permissionKeys.grouped(),
    queryFn: () => listPermissionsGroupedQuery(),
    // The module × action catalog barely ever changes — cheap to keep
    // around longer than this app's general 30s default (lib/query-client.ts).
    staleTime: 5 * 60 * 1000,
  })

export const modulesQueryOptions = () =>
  queryOptions({
    queryKey: permissionKeys.modules(),
    queryFn: () => listModulesQuery(),
    staleTime: 5 * 60 * 1000,
  })
