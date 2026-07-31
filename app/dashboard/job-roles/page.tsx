import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { JobRolesTable } from "@/components/job-roles-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { jobPositionOptionsQueryOptions } from "@/lib/queries/job-positions"
import { jobRolesListQueryOptions } from "@/lib/queries/job-roles"
import { getCurrentUser } from "@/lib/session"

export default async function JobRolesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("job_roles.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Job Roles" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its job roles.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(jobRolesListQueryOptions(listParams)),
    queryClient.prefetchQuery(jobPositionOptionsQueryOptions(companyId)),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("job_roles.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("job_roles.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("job_roles.delete")

  return (
    <>
      <SiteHeader title="Job Roles" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <JobRolesTable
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
