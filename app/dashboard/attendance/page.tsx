import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { AttendanceCheckinWidget } from "@/components/attendance-checkin-widget"
import { AttendanceSummaryCards } from "@/components/attendance-summary-cards"
import { AttendanceTable } from "@/components/attendance-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { attendanceMonthlySummaryQueryOptions, todayAttendanceQueryOptions } from "@/lib/queries/attendance"
import { getCurrentUser } from "@/lib/session"

function currentYearMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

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
  ])

  const canExport = user.isSuperAdmin || user.permissions.includes("attendance.export")

  return (
    <>
      <SiteHeader title="Attendance" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <AttendanceCheckinWidget initialCompanyId={companyId} />
          <AttendanceSummaryCards initialCompanyId={companyId} />
          <AttendanceTable initialCompanyId={companyId} canExport={canExport} />
        </HydrationBoundary>
      </div>
    </>
  )
}
