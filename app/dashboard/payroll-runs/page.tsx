import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { PayrollRunsTable } from "@/components/payroll-runs-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { payrollRunsListQueryOptions } from "@/lib/queries/payroll-runs"
import { getCurrentUser } from "@/lib/session"
import type { PayrollRunStatus } from "@/lib/api"

export default async function PayrollRunsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  // Confirmed against apis/src/modules/payroll-run/payroll-run.routes.ts —
  // list/get are gated on "payroll.view" same as every other payroll read.
  if (!user.isSuperAdmin && !user.permissions.includes("payroll.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const status =
    params.status && params.status !== "all" ? (params.status as PayrollRunStatus) : undefined
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Payroll Runs" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its payroll runs.
          </p>
        </div>
      </>
    )
  }

  const listParams = { status, companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(payrollRunsListQueryOptions(listParams))

  // create/calculate/delete are all gated on "payroll.create" per the
  // backend routes — this list page's Create action only needs that one.
  const canCreate = user.isSuperAdmin || user.permissions.includes("payroll.create")

  return (
    <>
      <SiteHeader title="Payroll Runs" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <PayrollRunsTable
            initialStatus={params.status ?? "all"}
            initialCompanyId={companyId}
            canCreate={canCreate}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
