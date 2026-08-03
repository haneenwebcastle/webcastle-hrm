import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { EmployeeGroupsTable } from "@/components/employee-groups-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { employeeGroupsListQueryOptions } from "@/lib/queries/employee-groups"
import { getCurrentUser } from "@/lib/session"

export default async function EmployeeGroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("employee_groups.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Employee Groups" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its employee groups.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(employeeGroupsListQueryOptions(listParams))

  const canCreate = user.isSuperAdmin || user.permissions.includes("employee_groups.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("employee_groups.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("employee_groups.delete")

  return (
    <>
      <SiteHeader title="Employee Groups" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <p className="max-w-3xl text-sm text-muted-foreground">
          Audience/targeting sets used for internal mail and notifications — distinct from Roles, which
          grant permissions.
        </p>
        <HydrationBoundary state={dehydrate(queryClient)}>
          <EmployeeGroupsTable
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
