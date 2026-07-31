import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { OrgChartTree } from "@/components/org-chart-tree"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { orgChartQueryOptions } from "@/lib/queries/company-memberships"
import { getCurrentUser } from "@/lib/session"

export default async function OrgChartPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("employees.view")) {
    redirect("/dashboard")
  }

  // Same cookie-derived "sidebar preference, not a page filter" convention as
  // app/dashboard/departments/page.tsx — the reporting hierarchy always
  // belongs to exactly one company, so a Super Admin with none selected gets
  // the same blocking empty state instead of an ambiguous merged view.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Org Chart" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view its reporting hierarchy.
          </p>
        </div>
      </>
    )
  }

  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(orgChartQueryOptions(companyId))

  return (
    <>
      <SiteHeader title="Org Chart" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <OrgChartTree initialCompanyId={companyId} />
        </HydrationBoundary>
      </div>
    </>
  )
}
