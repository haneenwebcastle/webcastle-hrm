import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { notFound, redirect } from "next/navigation"
import { PayrollRunDetail } from "@/components/payroll-run-detail"
import { SiteHeader } from "@/components/site-header"
import { ApiError } from "@/lib/api"
import { getPayrollRunQuery } from "@/app/dashboard/payroll-runs/actions"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { payrollRunQueryOptions } from "@/lib/queries/payroll-runs"
import { getCurrentUser } from "@/lib/session"

function formatYearMonthTitle(yearMonth: string): string {
  const [year, month] = yearMonth.split("-")
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ]
  const monthIndex = Number(month) - 1
  if (!year || Number.isNaN(monthIndex) || monthIndex < 0 || monthIndex > 11) return yearMonth
  return `${monthNames[monthIndex]} ${year}`
}

export default async function PayrollRunDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("payroll.view")) {
    redirect("/dashboard")
  }

  const { id } = await params
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  let runTitle = "Payroll Run"
  try {
    const run = await getPayrollRunQuery(id, companyId)
    runTitle = `Payroll Run — ${formatYearMonthTitle(run.yearMonth)}`
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) notFound()
    throw error
  }

  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(payrollRunQueryOptions(id, companyId))

  // Confirmed against apis/src/modules/payroll-run/payroll-run.routes.ts and
  // payroll-adjustment.routes.ts:
  //   calculate / delete / adjustment create-edit-delete -> "payroll.create"
  //   approve / release                                  -> "payroll.approve"
  //   revert                                              -> "payroll.reject"
  //   payslip PDF download / register CSV export          -> "payroll.export"
  const canMutate = user.isSuperAdmin || user.permissions.includes("payroll.create")
  const canApprove = user.isSuperAdmin || user.permissions.includes("payroll.approve")
  const canReject = user.isSuperAdmin || user.permissions.includes("payroll.reject")
  const canExport = user.isSuperAdmin || user.permissions.includes("payroll.export")

  return (
    <>
      <SiteHeader title={runTitle} />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <PayrollRunDetail
            runId={id}
            initialCompanyId={companyId}
            canMutate={canMutate}
            canApprove={canApprove}
            canReject={canReject}
            canExport={canExport}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
