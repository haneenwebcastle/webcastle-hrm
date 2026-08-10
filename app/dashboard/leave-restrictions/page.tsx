import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { BlackoutPeriodsTable } from "@/components/blackout-periods-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { blackoutPeriodsListQueryOptions } from "@/lib/queries/blackout-periods"
import { getCurrentUser } from "@/lib/session"

export default async function LeaveRestrictionsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("leave_restrictions.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Leave Restrictions" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its blackout periods.
          </p>
        </div>
      </>
    )
  }

  const listParams = { companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(blackoutPeriodsListQueryOptions(listParams))

  const canManage = user.isSuperAdmin || user.permissions.includes("leave_restrictions.manage")

  return (
    <>
      <SiteHeader title="Leave Restrictions" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <p className="text-sm text-muted-foreground">
          Blackout periods block leave applications for a date range, optionally scoped to a department or leave
          type. The max-concurrent-absentees-per-department cap lives under Settings → Base.
        </p>
        <HydrationBoundary state={dehydrate(queryClient)}>
          <BlackoutPeriodsTable initialCompanyId={companyId} canManage={canManage} />
        </HydrationBoundary>
      </div>
    </>
  )
}
