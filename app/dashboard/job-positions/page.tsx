import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { JobPositionsTable } from "@/components/job-positions-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { jobPositionsListQueryOptions } from "@/lib/queries/job-positions"
import { getCurrentUser } from "@/lib/session"

export default async function JobPositionsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  // Permission key stays "designations" — see apis's module-registry.ts
  // comment on why this module (Job Position in the roadmap's naming) wasn't
  // given a fresh key.
  if (!user.isSuperAdmin && !user.permissions.includes("designations.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  // Same "blocking empty state for a Super Admin with no company selected"
  // convention as Departments — a job position always belongs to exactly
  // one department at exactly one company, so there's no meaningful
  // "All Companies" browsing mode here.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Job Positions" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its job positions.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(jobPositionsListQueryOptions(listParams)),
    queryClient.prefetchQuery(departmentOptionsQueryOptions(companyId)),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("designations.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("designations.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("designations.delete")

  return (
    <>
      <SiteHeader title="Job Positions" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <JobPositionsTable
            initialSearch={params.search ?? ""}
            initialCompanyId={companyId}
            canCreate={canCreate}
            canEdit={canEdit}
            canDelete={canDelete}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
