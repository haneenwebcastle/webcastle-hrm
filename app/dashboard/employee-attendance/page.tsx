import { redirect } from "next/navigation"
import { EmployeeAttendanceLookupPanel } from "@/components/employee-attendance-lookup-panel"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

// HR-only "look up any employee's attendance calendar" screen — gated on
// "attendance.view" (the same permission the backend's GET /attendance/
// calendar checks server-side when the query targets a membership other
// than the caller's own; see attendance.service.ts's getAttendanceCalendar).
// Like leave-ledger, this has no list to prefetch — it's parameterized
// entirely by which employee HR searches for client-side.
export default async function EmployeeAttendancePage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("attendance.view")) {
    redirect("/dashboard")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Employee Attendance" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to look up an employee&apos;s attendance.
          </p>
        </div>
      </>
    )
  }

  const canOverride = user.isSuperAdmin || user.permissions.includes("attendance.edit")

  return (
    <>
      <SiteHeader title="Employee Attendance" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <EmployeeAttendanceLookupPanel initialCompanyId={companyId} canOverride={canOverride} />
      </div>
    </>
  )
}
