import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { RotatingWorkTypesTable } from "@/components/rotating-work-types-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { rotatingWorkTypesListQueryOptions } from "@/lib/queries/rotating-work-types"
import { workTypeOptionsQueryOptions } from "@/lib/queries/work-types"
import { getCurrentUser } from "@/lib/session"

export default async function RotatingWorkTypesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("rotating_work_types.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Rotating Work Types" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its rotating work types.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(rotatingWorkTypesListQueryOptions(listParams)),
    queryClient.prefetchQuery(workTypeOptionsQueryOptions(companyId)),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("rotating_work_types.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("rotating_work_types.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("rotating_work_types.delete")

  return (
    <>
      <SiteHeader title="Rotating Work Types" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <RotatingWorkTypesTable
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
