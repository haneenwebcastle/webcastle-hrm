import { redirect } from "next/navigation"
import { TeamLeaveCalendar } from "@/components/team-leave-calendar"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

// Team/Department leave calendar (Phase 6 task #227) — every employee can
// always see their OWN department's approved-leave calendar (no permission
// needed, same self-service carve-out as "My Leave"); picking a DIFFERENT
// department requires "leave.view", enforced both here (hides the picker)
// and server-side (apis's leave-application.service.ts's
// getTeamLeaveCalendar — defense in depth, not just a UI nicety).
export default async function LeaveCalendarPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Leave Calendar" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view its leave calendar.
          </p>
        </div>
      </>
    )
  }

  const canViewOtherDepartments = user.isSuperAdmin || user.permissions.includes("leave.view")

  return (
    <>
      <SiteHeader title="Leave Calendar" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <p className="text-sm text-muted-foreground">
          Who&apos;s on approved leave this month, by department.
        </p>
        <TeamLeaveCalendar initialCompanyId={companyId} canViewOtherDepartments={canViewOtherDepartments} />
      </div>
    </>
  )
}
