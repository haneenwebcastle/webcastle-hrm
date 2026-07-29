import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { UsersTable } from "@/components/users-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { rolesListQueryOptions } from "@/lib/queries/roles"
import { usersListQueryOptions } from "@/lib/queries/users"
import { getCurrentUser } from "@/lib/session"

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("users.view")) {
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
  const listParams = { search: params.search, companyId, page, limit: 20 }

  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(usersListQueryOptions(listParams)),
    // Every role, not just the current page's worth — UsersTable needs the
    // full set to resolve each row's role name and to populate pickers.
    queryClient.prefetchQuery(rolesListQueryOptions({ limit: 100 })),
    queryClient.prefetchQuery(permissionsGroupedQueryOptions()),
    ...(user.isSuperAdmin
      ? [queryClient.prefetchQuery(companiesListQueryOptions({ limit: 100 }))]
      : []),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("users.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("users.edit")
  const canAssign = user.isSuperAdmin || user.permissions.includes("users.assign")
  const canManageDirect = user.isSuperAdmin || user.permissions.includes("users.manage")
  const canDelete = user.isSuperAdmin || user.permissions.includes("users.delete")

  return (
    <>
      <SiteHeader title="Users" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <UsersTable
            initialSearch={params.search ?? ""}
            initialCompanyId={companyId}
            currentUserId={user.id}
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
