import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { CompaniesTable } from "@/components/companies-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { getCurrentUser } from "@/lib/session"

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; isActive?: string; page?: string }>
}) {
  // The actual access-control enforcement point for this specific page —
  // independent of whether the sidebar nav link is hidden, and independent
  // of app/dashboard/layout.tsx only checking "signed in." Permission-gated
  // (company.view), not superadmin-only: a Super Admin sees every company;
  // anyone else with company.view sees the same page, scoped server-side
  // to just their own company (see companyService.listCompanies).
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("company.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const isActive = params.isActive === "false" ? false : undefined
  const listParams = { search: params.search, isActive, page, limit: 20 }

  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(companiesListQueryOptions(listParams))

  // Cookie-derived (see lib/company-cookie.ts) — same "which company is the
  // sidebar switcher on" preference the Employees page reads, used here purely
  // to avoid this table briefly showing every company before narrowing to
  // the one already selected (see components/companies-table.tsx).
  const initialCompanyId = await getSelectedCompanyIdFromCookies()

  // create is Super Admin-only regardless of the company.create permission
  // key (see company.service.ts's createCompany) — creating a company means
  // provisioning a brand-new tenant, which has no "my own company" scope.
  const canCreate = user.isSuperAdmin
  const canEdit = user.isSuperAdmin || user.permissions.includes("company.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("company.delete")

  return (
    <>
      <SiteHeader title="Companies" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <CompaniesTable
            initialSearch={params.search ?? ""}
            initialShowInactive={params.isActive === "false"}
            initialCompanyId={initialCompanyId}
            canCreate={canCreate}
            canEdit={canEdit}
            canDelete={canDelete}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
