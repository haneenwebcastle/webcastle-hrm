import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { DepartmentsTree } from "@/components/departments-tree"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { departmentTreeQueryOptions } from "@/lib/queries/departments"
import { getCurrentUser } from "@/lib/session"

export default async function DepartmentsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("departments.view")) {
    redirect("/dashboard")
  }

  // Same cookie-derived "sidebar preference, not a page filter" convention
  // as app/dashboard/employees/page.tsx — a department always belongs to
  // exactly one company (no "All Companies" browsing mode here, unlike
  // Roles), so a Super Admin with none selected gets the same blocking empty
  // state Employees uses rather than an ambiguous merged view.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Departments" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its departments.
          </p>
        </div>
      </>
    )
  }

  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(departmentTreeQueryOptions(companyId))

  const canCreate = user.isSuperAdmin || user.permissions.includes("departments.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("departments.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("departments.delete")

  return (
    <>
      <SiteHeader title="Departments" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <DepartmentsTree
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
