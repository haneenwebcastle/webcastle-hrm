import { redirect } from "next/navigation"
import { LeaveReportsView } from "@/components/leave-reports-view"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

// Dedicated leave reports (Phase 6 task #229 — FR-3.7). Gated on
// "leave.export" — the same key attendance's analogous admin report
// endpoint uses (see apis's attendance.routes.ts's GET /attendance/report),
// rather than a new permission for what's really the same "pull an
// aggregate report" capability.
export default async function LeaveReportsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("leave.export")) {
    redirect("/dashboard")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Leave Reports" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view its leave reports.
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      <SiteHeader title="Leave Reports" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <LeaveReportsView initialCompanyId={companyId} />
      </div>
    </>
  )
}
