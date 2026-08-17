import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { MyHolidaysList } from "@/components/my-holidays-list"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { myHolidaysQueryOptions } from "@/lib/queries/my-holidays"
import { getCurrentUser } from "@/lib/session"

/**
 * "My Holidays" — a purely self-scoped, read-only view of the holidays that
 * apply to the signed-in employee's own department (or the company Default
 * calendar, if their department has none set — see holiday.service.ts's
 * resolveEffectiveHolidayCalendarId). Deliberately kept separate from the
 * admin Holiday Calendars management pages: no calendar picker, no
 * cross-department preview — confirmed with the user as the intended design
 * (every employee, including HR/Admin, only ever sees their OWN calendar
 * here).
 */
export default async function MyHolidaysPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  // A Super Admin with no company selected has no personal membership in
  // any company, so there's nothing to resolve — same guard as My Leave's
  // page.tsx, shown before ever calling getMyHolidays (which would otherwise
  // throw the "no employee record" NotFoundError below).
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="My Holidays" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view holidays.
          </p>
        </div>
      </>
    )
  }

  const year = new Date().getFullYear()
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(myHolidaysQueryOptions({ year, companyId }))

  return (
    <>
      <SiteHeader title="My Holidays" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <p className="text-sm text-muted-foreground">
          The holidays that apply to you this year, your company&apos;s holiday calendar, or your department&apos;s own if one has been set up specifically for it.
        </p>
        <HydrationBoundary state={dehydrate(queryClient)}>
          <MyHolidaysList initialYear={year} initialCompanyId={companyId} />
        </HydrationBoundary>
      </div>
    </>
  )
}
