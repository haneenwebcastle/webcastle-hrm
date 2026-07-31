import { queryOptions } from "@tanstack/react-query"

import { listModuleSettingsQuery } from "@/app/dashboard/settings/actions"

export interface ModuleSettingsParams {
  module: string
  companyId?: string
  departmentId?: string
  employeeId?: string
}

export const settingKeys = {
  all: ["settings"] as const,
  lists: () => [...settingKeys.all, "list"] as const,
  list: (params: ModuleSettingsParams) => [...settingKeys.lists(), params] as const,
}

export const moduleSettingsQueryOptions = (params: ModuleSettingsParams) =>
  queryOptions({
    queryKey: settingKeys.list(params),
    queryFn: () => listModuleSettingsQuery(params),
  })
