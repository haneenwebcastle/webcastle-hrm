import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { notFound, redirect } from "next/navigation"
import { HolidaysTable } from "@/components/holidays-table"
import { SiteHeader } from "@/components/site-header"
import { ApiError } from "@/lib/api"
import { getHolidayCalendarQuery } from "@/app/dashboard/holiday-calendars/actions"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { holidaysListQueryOptions } from "@/lib/queries/holidays"
import { getCurrentUser } from "@/lib/session"

export default async function CalendarHolidaysPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("holiday_calendars.view")) {
    redirect("/dashboard")
  }

  const { id: holidayCalendarId } = await params

  // Same "Super Admin has to have a company selected" resolution as the
  // parent /dashboard/holiday-calendars list page — this detail page never
  // had it, which is exactly why GET /holidays kept 400ing with "companyId
  // is required for a Super Admin actor" only from here, never from the
  // calendars list itself.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  let calendarName = "Holidays"
  try {
    const calendar = await getHolidayCalendarQuery(holidayCalendarId)
    calendarName = calendar.name
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) notFound()
    throw error
  }

  const listParams = { holidayCalendarId, companyId, page: 1, limit: 100 }
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(holidaysListQueryOptions(listParams))

  // Holiday create/edit/delete have their own dedicated permission keys
  // (see module-registry.ts's holidays entry), separate from
  // holiday_calendars.* — a role could manage the calendar shell without
  // being trusted to edit its dates, or vice versa.
  const canCreate = user.isSuperAdmin || user.permissions.includes("holidays.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("holidays.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("holidays.delete")

  return (
    <>
      <SiteHeader title={`Holidays — ${calendarName}`} />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <HolidaysTable
            holidayCalendarId={holidayCalendarId}
            initialCompanyId={companyId}
            canCreate={canCreate}
            canEdit={canEdit}
            canDelete={canDelete}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
