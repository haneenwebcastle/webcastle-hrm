"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts"

import type { PayrollRunHistoryEntry } from "@/lib/api"
import { formatMinorUnits } from "@/lib/format-money"
import { payrollHistoryQueryOptions } from "@/lib/queries/payroll-history"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { PayrollRunStatusBadge } from "@/components/payroll-run-status-badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

// "YYYY-MM" -> "August 2026" — same local helper as
// payroll-runs-table.tsx/payroll-run-detail.tsx (format-money.ts is
// money-only, no shared date-label utility in this codebase yet).
function formatYearMonth(yearMonth: string): string {
  const [year, month] = yearMonth.split("-")
  const monthIndex = Number(month) - 1
  if (!year || Number.isNaN(monthIndex) || monthIndex < 0 || monthIndex > 11) return yearMonth
  return `${MONTH_NAMES[monthIndex]} ${year}`
}

// Short form for the chart's x-axis ("Aug 2026") — the table uses the full
// month name, but that's too wide once several bars are on screen at once.
function formatYearMonthShort(yearMonth: string): string {
  const [year, month] = yearMonth.split("-")
  const monthIndex = Number(month) - 1
  if (!year || Number.isNaN(monthIndex) || monthIndex < 0 || monthIndex > 11) return yearMonth
  return `${MONTH_NAMES[monthIndex].slice(0, 3)} ${year.slice(2)}`
}

const chartConfig = {
  net: {
    label: "Net Pay",
    color: "var(--primary)",
  },
} satisfies ChartConfig

interface PayrollHistoryTableProps {
  initialFromYearMonth: string
  initialToYearMonth: string
  initialCompanyId?: string
}

export function PayrollHistoryTable({
  initialFromYearMonth,
  initialToYearMonth,
  initialCompanyId,
}: PayrollHistoryTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const companyId = useActiveCompanyId(initialCompanyId)

  const fromYearMonth = searchParams.get("from") ?? initialFromYearMonth
  const toYearMonth = searchParams.get("to") ?? initialToYearMonth

  const [fromInput, setFromInput] = React.useState(fromYearMonth)
  const [toInput, setToInput] = React.useState(toYearMonth)
  // Keep the inputs in sync if the URL changes from outside this form (e.g.
  // back/forward navigation) — same "adjust state during render on prop
  // change" pattern as chart-area-interactive.tsx, not a useEffect.
  const [prevFrom, setPrevFrom] = React.useState(fromYearMonth)
  const [prevTo, setPrevTo] = React.useState(toYearMonth)
  if (fromYearMonth !== prevFrom || toYearMonth !== prevTo) {
    setPrevFrom(fromYearMonth)
    setPrevTo(toYearMonth)
    setFromInput(fromYearMonth)
    setToInput(toYearMonth)
  }

  const listParams = { companyId, fromYearMonth, toYearMonth }
  const { data, isPending, isFetching, isError, error } = useQuery(
    payrollHistoryQueryOptions(listParams)
  )

  const handleApplyRange = (e: React.FormEvent) => {
    e.preventDefault()
    const next = new URLSearchParams(searchParams.toString())
    if (fromInput) next.set("from", fromInput)
    if (toInput) next.set("to", toInput)
    router.push(`/dashboard/payroll-history?${next.toString()}`)
  }

  const entries: PayrollRunHistoryEntry[] = data ?? []
  const chartData = entries.map((entry) => ({
    period: formatYearMonthShort(entry.yearMonth),
    net: entry.totalNetPayMinorUnits / 100,
  }))

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load payroll history: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={handleApplyRange} className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="payroll-history-from">From</Label>
          <Input
            id="payroll-history-from"
            type="month"
            value={fromInput}
            onChange={(e) => setFromInput(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="payroll-history-to">To</Label>
          <Input
            id="payroll-history-to"
            type="month"
            value={toInput}
            onChange={(e) => setToInput(e.target.value)}
          />
        </div>
        <Button type="submit" variant="outline">
          Apply
        </Button>
      </form>

      {entries.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Net Pay Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="aspect-auto h-[220px] w-full">
              <BarChart data={chartData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="period" tickLine={false} axisLine={false} tickMargin={8} />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      formatter={(value) => formatMinorUnits(Number(value) * 100)}
                    />
                  }
                />
                <Bar dataKey="net" fill="var(--color-net)" radius={4} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      )}

      <div
        className={`overflow-hidden rounded-lg border transition-opacity ${
          isFetching && !isPending ? "opacity-60" : ""
        }`}
      >
        <Table>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead>Period</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Employees</TableHead>
              <TableHead className="text-right">Gross</TableHead>
              <TableHead className="text-right">Deductions</TableHead>
              <TableHead className="text-right">Net</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : entries.length ? (
              entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="font-medium">{formatYearMonth(entry.yearMonth)}</TableCell>
                  <TableCell>
                    <PayrollRunStatusBadge status={entry.status} />
                  </TableCell>
                  <TableCell className="text-right">{entry.employeeCount}</TableCell>
                  <TableCell className="text-right">{formatMinorUnits(entry.totalGrossEarningsMinorUnits)}</TableCell>
                  <TableCell className="text-right">{formatMinorUnits(entry.totalDeductionsMinorUnits)}</TableCell>
                  <TableCell className="text-right">{formatMinorUnits(entry.totalNetPayMinorUnits)}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center">
                  No payroll runs in this period.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
