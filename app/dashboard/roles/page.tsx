import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { RolesTable } from "@/components/roles-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { rolesListQueryOptions } from "@/lib/queries/roles"
import { getCurrentUser } from "@/lib/session"

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  // Page-specific authorization on top of layout.tsx's "signed in" check —
  // same pattern as app/dashboard/companies/page.tsx.
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("roles.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  // Which company's roles a Super Admin is browsing — same cookie-derived
  // "sidebar preference, not a page filter" convention as
  // app/dashboard/employees/page.tsx. Unlike Employees, "no company
  // selected" is a valid, deliberate state here (a Super Admin can
  // legitimately browse every company's roles at once via "All
  // Companies") rather than an empty state to block on — see
  // role.service.ts's listRoles.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined
  const listParams = { search: params.search, companyId, page, limit: 20 }

  // Prefetch on the server and hand the result to the client via
  // dehydrate/HydrationBoundary — RolesTable's own `useQuery` (same
  // queryOptions helper, same params below) then hydrates from this instead
  // of refetching, and takes over from there for any client-side
  // interaction (pagination, search, mutations).
  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(rolesListQueryOptions(listParams)),
    queryClient.prefetchQuery(permissionsGroupedQueryOptions()),
  ])

  const canManage =
    user.isSuperAdmin ||
    user.permissions.includes("roles.create") ||
    user.permissions.includes("roles.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("roles.delete")

  return (
    <>
      <SiteHeader title="Roles" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <RolesTable
            initialSearch={params.search ?? ""}
            initialCompanyId={companyId}
            isSuperAdmin={user.isSuperAdmin}
            canManage={canManage}
            canDelete={canDelete}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
