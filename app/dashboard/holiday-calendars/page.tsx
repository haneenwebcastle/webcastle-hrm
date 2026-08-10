import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { HolidayCalendarsTable } from "@/components/holiday-calendars-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { holidayCalendarsListQueryOptions } from "@/lib/queries/holiday-calendars"
import { getCurrentUser } from "@/lib/session"

export default async function HolidayCalendarsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("holiday_calendars.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Holiday Calendars" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its holiday calendars.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(holidayCalendarsListQueryOptions(listParams))

  const canCreate = user.isSuperAdmin || user.permissions.includes("holiday_calendars.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("holiday_calendars.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("holiday_calendars.delete")

  return (
    <>
      <SiteHeader title="Holiday Calendars" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <HolidayCalendarsTable
            initialSearch={params.search ?? ""}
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
