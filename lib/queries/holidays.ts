import { queryOptions } from "@tanstack/react-query"

import { listHolidaysQuery } from "@/app/dashboard/holiday-calendars/actions"

export interface HolidaysListParams {
  holidayCalendarId?: string
  fromDate?: string
  toDate?: string
  companyId?: string
  page?: number
  limit?: number
}

export const holidayKeys = {
  all: ["holidays"] as const,
  lists: () => [...holidayKeys.all, "list"] as const,
  list: (params: HolidaysListParams) => [...holidayKeys.lists(), params] as const,
}

export const holidaysListQueryOptions = (params: HolidaysListParams) =>
  queryOptions({
    queryKey: holidayKeys.list(params),
    queryFn: () => listHolidaysQuery(params),
  })
