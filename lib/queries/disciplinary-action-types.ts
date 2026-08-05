import { queryOptions } from "@tanstack/react-query"

import {
  getDisciplinaryActionTypeOptionsQuery,
  listDisciplinaryActionTypesQuery,
} from "@/app/dashboard/disciplinary-action-types/actions"
import type { DisciplinaryActionSeverity } from "@/lib/api"

export interface DisciplinaryActionTypesListParams {
  search?: string
  severity?: DisciplinaryActionSeverity
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const disciplinaryActionTypeKeys = {
  all: ["disciplinary-action-types"] as const,
  lists: () => [...disciplinaryActionTypeKeys.all, "list"] as const,
  list: (params: DisciplinaryActionTypesListParams) => [...disciplinaryActionTypeKeys.lists(), params] as const,
  options: (companyId?: string) => [...disciplinaryActionTypeKeys.all, "options", companyId] as const,
}

export const disciplinaryActionTypesListQueryOptions = (params: DisciplinaryActionTypesListParams) =>
  queryOptions({
    queryKey: disciplinaryActionTypeKeys.list(params),
    queryFn: () => listDisciplinaryActionTypesQuery(params),
  })

export const disciplinaryActionTypeOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: disciplinaryActionTypeKeys.options(companyId),
    queryFn: () => getDisciplinaryActionTypeOptionsQuery(companyId),
  })
