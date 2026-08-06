"use client"

import { useQuery } from "@tanstack/react-query"

import { attendanceMonthlySummaryQueryOptions } from "@/lib/queries/attendance"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

function currentYearMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

/**
 * Same grid-of-Cards convention as section-cards.tsx (the Dashboard's stat
 * cards), simplified — this month's rollup has no meaningful "trend vs. last
 * period" to show yet, so no CardAction/CardFooter trend badges.
 */
export function AttendanceSummaryCards({ initialCompanyId }: { initialCompanyId?: string }) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const yearMonth = currentYearMonth()

  const { data, isPending } = useQuery(attendanceMonthlySummaryQueryOptions({ companyId, yearMonth }))

  const totalHours = data ? (data.totalWorkedMinutes / 60).toFixed(1) : "—"

  return (
    <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs sm:grid-cols-2 lg:grid-cols-4 dark:*:data-[slot=card]:bg-card">
      <Card>
        <CardHeader>
          <CardDescription>Present Days</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {isPending ? "…" : (data?.presentDays ?? 0)}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>Absent Days</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {isPending ? "…" : (data?.absentDays ?? 0)}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>Late Count</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {isPending ? "…" : (data?.lateCount ?? 0)}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>Total Worked Hours</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">{isPending ? "…" : totalHours}</CardTitle>
        </CardHeader>
      </Card>
    </div>
  )
}
