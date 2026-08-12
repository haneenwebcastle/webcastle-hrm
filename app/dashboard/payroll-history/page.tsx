import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"

import { PayrollHistoryTable } from "@/components/payroll-history-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { payrollHistoryQueryOptions } from "@/lib/queries/payroll-history"
import { getCurrentUser } from "@/lib/session"

/** "YYYY-MM" for `monthsAgo` months before today, month-clamped like Date already does (no day-of-month overflow to worry about since this only ever sets year/month). */
function yearMonthMonthsAgo(monthsAgo: number): string {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - monthsAgo)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

export default async function PayrollHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  // Same gate as app-sidebar.tsx's /dashboard/payroll-history link and
  // /dashboard/payroll-runs — history is a read view over the same payroll
  // module, not a separate permission.
  if (!user.isSuperAdmin && !user.permissions.includes("payroll.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  // Defaults to the last 6 months so the page is useful with zero clicks —
  // matches the task's "sensible recent range" ask. Both ends are still
  // driven off the URL so the range survives a refresh/share, same as the
  // payroll runs list's status/page params.
  const fromYearMonth = params.from ?? yearMonthMonthsAgo(5)
  const toYearMonth = params.to ?? yearMonthMonthsAgo(0)

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Payroll History" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view its payroll history.
          </p>
        </div>
      </>
    )
  }

  const listParams = { companyId, fromYearMonth, toYearMonth }
  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(payrollHistoryQueryOptions(listParams))

  return (
    <>
      <SiteHeader title="Payroll History" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <PayrollHistoryTable
            initialFromYearMonth={fromYearMonth}
            initialToYearMonth={toYearMonth}
            initialCompanyId={companyId}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
