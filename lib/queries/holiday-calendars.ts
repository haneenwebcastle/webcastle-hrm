import { queryOptions } from "@tanstack/react-query"

import {
  getHolidayCalendarOptionsQuery,
  listHolidayCalendarsQuery,
} from "@/app/dashboard/holiday-calendars/actions"

export interface HolidayCalendarsListParams {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}

export const holidayCalendarKeys = {
  all: ["holiday-calendars"] as const,
  lists: () => [...holidayCalendarKeys.all, "list"] as const,
  list: (params: HolidayCalendarsListParams) => [...holidayCalendarKeys.lists(), params] as const,
  options: (companyId?: string) => [...holidayCalendarKeys.all, "options", companyId] as const,
}

export const holidayCalendarsListQueryOptions = (params: HolidayCalendarsListParams) =>
  queryOptions({
    queryKey: holidayCalendarKeys.list(params),
    queryFn: () => listHolidayCalendarsQuery(params),
  })

export const holidayCalendarOptionsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: holidayCalendarKeys.options(companyId),
    queryFn: () => getHolidayCalendarOptionsQuery(companyId),
  })
