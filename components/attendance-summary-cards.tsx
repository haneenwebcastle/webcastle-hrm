"use client"

import { useQuery } from "@tanstack/react-query"

import { attendanceMonthlySummaryQueryOptions, currentYearMonth } from "@/lib/queries/attendance"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { noMembershipAttendanceMessage } from "@/lib/attendance-errors"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

interface AttendanceSummaryCardsProps {
  initialCompanyId?: string
  /** Which month's rollup to show — defaults to the current calendar month for backward compat, but callers showing an AttendanceCalendar alongside these cards should pass that calendar's currently-displayed month (via its `onMonthChange`) so the two stay in sync instead of the cards being pinned to "this month" while the grid below has been navigated elsewhere. */
  yearMonth?: string
  /** Whose attendance to summarize — omit for the self-view page (backend resolves the caller's own membership); pass the looked-up employee's membershipId for HR's Employee Attendance Lookup page, same convention as AttendanceCalendar's own `membershipId` prop. */
  membershipId?: string
}

/**
 * Same grid-of-Cards convention as section-cards.tsx (the Dashboard's stat
 * cards), simplified — this month's rollup has no meaningful "trend vs. last
 * period" to show yet, so no CardAction/CardFooter trend badges.
 */
export function AttendanceSummaryCards({ initialCompanyId, yearMonth, membershipId }: AttendanceSummaryCardsProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const resolvedYearMonth = yearMonth ?? currentYearMonth()

  const { data, isPending, isError, error } = useQuery(
    attendanceMonthlySummaryQueryOptions({ companyId, membershipId, yearMonth: resolvedYearMonth })
  )

  const totalHours = data ? (data.totalWorkedMinutes / 60).toFixed(1) : "—"

  const noMembershipMessage = isError ? noMembershipAttendanceMessage(error) : null

  if (noMembershipMessage) {
    return <p className="text-sm text-muted-foreground">{noMembershipMessage}</p>
  }

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load the attendance summary: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs sm:grid-cols-2 xl:grid-cols-4 dark:*:data-[slot=card]:bg-card">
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
          <CardDescription>Half Days</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {isPending ? "…" : (data?.halfDays ?? 0)}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>On Leave</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {isPending ? "…" : (data?.onLeaveDays ?? 0)}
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
      {/*
       * LOP (Loss of Pay, e.g. sandwich-leave) is a distinct field from
       * absentDays on purpose (see attendance-summary.mongoose.ts) so
       * payroll can read it separately — but most companies never trigger it
       * (the sandwich-leave policy is opt-in), so this card only appears
       * once there's an actual nonzero value, same "don't show an always-0
       * card for a policy this company doesn't use" precedent as the
       * late-coming deduction card below.
       */}
      {!isPending && (data?.lopDays ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardDescription>LOP Days</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">{data?.lopDays}</CardTitle>
          </CardHeader>
        </Card>
      )}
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
      {/*
       * Phase 5b: the late-coming-to-deduction policy is opt-in per company
       * (Settings → Attendance → Advanced) and most companies will never
       * turn it on — so this card only appears at all once there's an
       * actual nonzero deduction to show, never as an empty "0" card that'd
       * raise "what is this?" for a company that doesn't use the policy.
       */}
      {!isPending && (data?.lateDeductionDays ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardDescription>Late-coming deduction</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              −{data?.lateDeductionDays} day{data?.lateDeductionDays === 1 ? "" : "s"}
            </CardTitle>
          </CardHeader>
        </Card>
      )}
    </div>
  )
}
