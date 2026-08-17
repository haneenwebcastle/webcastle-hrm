import { redirect } from "next/navigation"
import { EmployeeAttendanceLookupPanel } from "@/components/employee-attendance-lookup-panel"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

// HR-only "look up any employee's attendance calendar" screen — gated on
// "attendance.view_all" (the same permission the backend's GET /attendance/
// calendar checks server-side when the query targets a membership other
// than the caller's own; see attendance.service.ts's getAttendanceCalendar).
// Deliberately NOT "attendance.view" — every employee gets that by default
// for their own self-service Attendance page, so gating this HR lookup on
// the same key would mean granting one always granted the other (see
// apis's module-registry.ts's "attendance" module comment for the fix).
// Like leave-ledger, this has no list to prefetch — it's parameterized
// entirely by which employee HR searches for client-side.
export default async function EmployeeAttendancePage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("attendance.view_all")) {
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
