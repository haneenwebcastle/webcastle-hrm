import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { LeaveApplicationsPanel } from "@/components/leave-applications-panel"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { leaveApplicationsListQueryOptions } from "@/lib/queries/leave-applications"
import { leaveBalancesQueryOptions } from "@/lib/queries/leave-ledger"
import { leaveTypeOptionsQueryOptions } from "@/lib/queries/leave-types"
import { getCurrentUser } from "@/lib/session"

/**
 * Self-service "My Leave" — applying, viewing balance, and history are
 * personal to every employee, same no-permission-gate-on-the-page precedent
 * as /dashboard/attendance (see that page's header comment). The sidebar
 * link is gated on leave.view (which the default Employee role template
 * already grants — see default-role-templates.ts's EMPLOYEE_KEYS), but this
 * page itself stays reachable by direct URL for anyone signed in.
 */
export default async function LeaveApplicationsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="My Leave" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view leave.
          </p>
        </div>
      </>
    )
  }

  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(leaveBalancesQueryOptions({ companyId })),
    queryClient.prefetchQuery(leaveApplicationsListQueryOptions({ companyId, page: 1, limit: 20 })),
    queryClient.prefetchQuery(leaveTypeOptionsQueryOptions(companyId)),
  ])

  return (
    <>
      <SiteHeader title="My Leave" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <LeaveApplicationsPanel initialCompanyId={companyId} />
        </HydrationBoundary>
      </div>
    </>
  )
}
