import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { SalaryStructuresTable } from "@/components/salary-structures-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { salaryStructuresListQueryOptions } from "@/lib/queries/salary-structures"
import { getCurrentUser } from "@/lib/session"

export default async function SalaryStructuresPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  // Confirmed against apis/src/modules/salary-structure/salary-structure.routes.ts —
  // gated on the "salary_structures" permission module, not the generic
  // "payroll" one the sidebar currently reuses for its nav entry (see
  // app-sidebar.tsx's "payroll.view") — matching the backend's actual
  // requirement here.
  if (!user.isSuperAdmin && !user.permissions.includes("salary_structures.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Salary Structures" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its salary structures.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(salaryStructuresListQueryOptions(listParams))

  const canCreate = user.isSuperAdmin || user.permissions.includes("salary_structures.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("salary_structures.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("salary_structures.delete")

  return (
    <>
      <SiteHeader title="Salary Structures" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <SalaryStructuresTable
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
