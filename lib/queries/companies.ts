import { queryOptions } from "@tanstack/react-query"

import { listCompaniesQuery } from "@/app/dashboard/companies/actions"

export interface CompaniesListParams {
  search?: string
  isActive?: boolean
  page?: number
  limit?: number
}

export const companyKeys = {
  all: ["companies"] as const,
  lists: () => [...companyKeys.all, "list"] as const,
  list: (params: CompaniesListParams) => [...companyKeys.lists(), params] as const,
}

export const companiesListQueryOptions = (params: CompaniesListParams) =>
  queryOptions({
    queryKey: companyKeys.list(params),
    queryFn: () => listCompaniesQuery(params),
  })
