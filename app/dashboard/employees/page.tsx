import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { EmployeesTable } from "@/components/employees-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { rolesListQueryOptions } from "@/lib/queries/roles"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { getCurrentUser } from "@/lib/session"

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("employees.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  // Which company is a per-Super-Admin sidebar preference, not a page
  // filter — deliberately sourced from a cookie rather than the URL (no
  // raw Mongo ObjectId in the address bar, and no non-superadmin able to
  // smuggle another company's id through a query string). Reading it here,
  // server-side, is what lets the very first render prefetch the correctly
  // scoped list — see lib/company-cookie.ts for the full rationale.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  // A Super Admin has no company of their own — the API requires an
  // explicit companyId from them (see company-membership.service.ts's
  // resolveTargetCompanyId) and rejects the request with 400 otherwise. Same
  // cookie + initialCompanyId handoff pattern as /dashboard/settings and
  // /dashboard/audit-log: a non-superadmin's own company is applied
  // server-side regardless of this value, so this empty state only ever
  // shows for a Super Admin who hasn't picked a company yet.
  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Employees" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its employees.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, page, limit: 20 }

  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(membershipsListQueryOptions(listParams)),
    // Every role at this company, not just the current page's worth —
    // EmployeesTable needs the full set to populate the assign-role/
    // create-employee pickers. Scoped by companyId for the same reason
    // membershipsListQueryOptions above is — see role.mongoose.ts.
    queryClient.prefetchQuery(rolesListQueryOptions({ limit: 100, companyId })),
    queryClient.prefetchQuery(permissionsGroupedQueryOptions()),
    ...(user.isSuperAdmin
      ? [queryClient.prefetchQuery(companiesListQueryOptions({ limit: 100 }))]
      : []),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("employees.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("employees.edit")
  const canAssign = user.isSuperAdmin || user.permissions.includes("employees.assign")
  const canManageDirect = user.isSuperAdmin || user.permissions.includes("employees.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("employees.delete")

  return (
    <>
      <SiteHeader title="Employees" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <EmployeesTable
            initialSearch={params.search ?? ""}
            initialCompanyId={companyId}
            currentEmployeeId={user.id}
            isSuperAdmin={user.isSuperAdmin}
            canCreate={canCreate}
            canEdit={canEdit}
            canAssign={canAssign}
            canManageDirect={canManageDirect}
            canDelete={canDelete}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
