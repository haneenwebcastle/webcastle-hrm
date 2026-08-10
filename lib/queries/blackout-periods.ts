import { queryOptions } from "@tanstack/react-query"

import { listBlackoutPeriodsQuery } from "@/app/dashboard/leave-restrictions/actions"

export interface BlackoutPeriodsListParams {
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const blackoutPeriodKeys = {
  all: ["blackout-periods"] as const,
  lists: () => [...blackoutPeriodKeys.all, "list"] as const,
  list: (params: BlackoutPeriodsListParams) => [...blackoutPeriodKeys.lists(), params] as const,
}

export const blackoutPeriodsListQueryOptions = (params: BlackoutPeriodsListParams) =>
  queryOptions({
    queryKey: blackoutPeriodKeys.list(params),
    queryFn: () => listBlackoutPeriodsQuery(params),
  })
