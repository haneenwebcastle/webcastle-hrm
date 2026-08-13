import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { AttendanceSelfView } from "@/components/attendance-self-view"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import {
  attendanceCalendarQueryOptions,
  attendanceMonthlySummaryQueryOptions,
  currentYearMonth,
  todayAttendanceQueryOptions,
} from "@/lib/queries/attendance"
import { getCurrentUser } from "@/lib/session"

/**
 * Self-service Attendance page — check-in/out, monthly summary, and history
 * are personal to every employee (same "no permission gate" precedent as
 * /dashboard/approvals — see attendance.routes.ts's header comment), so this
 * page only requires being signed in, not any attendance.* permission. The
 * sidebar link is still permission-gated (attendance.view) per the roadmap,
 * but the page itself stays reachable by direct URL for anyone signed in.
 */
export default async function AttendancePage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Attendance" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view attendance.
          </p>
        </div>
      </>
    )
  }

  const yearMonth = currentYearMonth()
  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(todayAttendanceQueryOptions(companyId)),
    queryClient.prefetchQuery(attendanceMonthlySummaryQueryOptions({ companyId, yearMonth })),
    queryClient.prefetchQuery(attendanceCalendarQueryOptions({ companyId, yearMonth })),
  ])

  const canExport = user.isSuperAdmin || user.permissions.includes("attendance.export")

  return (
    <>
      <SiteHeader title="Attendance" />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <AttendanceSelfView companyId={companyId} canExport={canExport} />
        </HydrationBoundary>
      </div>
    </>
  )
}
