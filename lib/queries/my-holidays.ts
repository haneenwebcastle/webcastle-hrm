import { queryOptions } from "@tanstack/react-query"

import { getMyHolidaysQuery } from "@/app/dashboard/my-holidays/actions"

export interface MyHolidaysParams {
  year: number
  companyId?: string
}

export const myHolidaysKeys = {
  all: ["my-holidays"] as const,
  list: (params: MyHolidaysParams) => [...myHolidaysKeys.all, params] as const,
}

export const myHolidaysQueryOptions = (params: MyHolidaysParams) =>
  queryOptions({
    queryKey: myHolidaysKeys.list(params),
    queryFn: () => getMyHolidaysQuery(params.year, params.companyId),
  })
