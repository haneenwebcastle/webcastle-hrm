import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { DisciplinaryActionTypesTable } from "@/components/disciplinary-action-types-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { disciplinaryActionTypesListQueryOptions } from "@/lib/queries/disciplinary-action-types"
import { getCurrentUser } from "@/lib/session"

export default async function DisciplinaryActionTypesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("disciplinary_action_types.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Disciplinary Action Types" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its disciplinary action types.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(disciplinaryActionTypesListQueryOptions(listParams))

  const canCreate = user.isSuperAdmin || user.permissions.includes("disciplinary_action_types.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("disciplinary_action_types.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("disciplinary_action_types.delete")

  return (
    <>
      <SiteHeader title="Disciplinary Action Types" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <DisciplinaryActionTypesTable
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
