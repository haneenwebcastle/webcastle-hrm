import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { SalaryComponentsTable } from "@/components/salary-components-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { salaryComponentsListQueryOptions } from "@/lib/queries/salary-components"
import { getCurrentUser } from "@/lib/session"
import type { SalaryComponentType } from "@/lib/api"

export default async function SalaryComponentsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string; type?: SalaryComponentType }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  // Confirmed against apis/src/modules/salary-component/salary-component.routes.ts —
  // the backend gates these endpoints on the "salary_components" permission
  // module, not the generic "payroll" one the sidebar nav item currently
  // reuses (see app-sidebar.tsx's "payroll.view" entry) — matching the
  // backend's actual requirement here, not the sidebar's, since a mismatch
  // would otherwise let the nav link render for someone whose actual API
  // calls then 403.
  if (!user.isSuperAdmin && !user.permissions.includes("salary_components.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Salary Components" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its salary components.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, type: params.type, page, limit: 20 }
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(salaryComponentsListQueryOptions(listParams))

  const canCreate = user.isSuperAdmin || user.permissions.includes("salary_components.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("salary_components.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("salary_components.delete")

  return (
    <>
      <SiteHeader title="Salary Components" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <SalaryComponentsTable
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
