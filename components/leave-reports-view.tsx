"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"

import type { LeaveBalanceSummaryRow, LeaveUsageSummaryRow } from "@/lib/api"
import { leaveBalanceSummaryQueryOptions, leaveUsageSummaryQueryOptions } from "@/lib/queries/leave-reports"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"

interface LeaveReportsViewProps {
  initialCompanyId?: string
}

const currentYear = new Date().getFullYear()

export function LeaveReportsView({ initialCompanyId }: LeaveReportsViewProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const [departmentId, setDepartmentId] = React.useState<string>("")
  const [leaveYear, setLeaveYear] = React.useState(currentYear)
  const [fromDate, setFromDate] = React.useState("")
  const [toDate, setToDate] = React.useState("")

  const { data: departmentOptions } = useQuery(departmentOptionsQueryOptions(companyId))

  const balanceParams = { companyId, departmentId: departmentId || undefined, leaveYear }
  const {
    data: balanceRows,
    isPending: balancePending,
    isError: balanceIsError,
    error: balanceError,
  } = useQuery(leaveBalanceSummaryQueryOptions(balanceParams))

  const usageParams = {
    companyId,
    departmentId: departmentId || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  }
  const {
    data: usageRows,
    isPending: usagePending,
    isError: usageIsError,
    error: usageError,
  } = useQuery(leaveUsageSummaryQueryOptions(usageParams))

  const balanceColumns = React.useMemo<ColumnDef<LeaveBalanceSummaryRow>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => <span className="font-medium">{row.original.employeeName}</span>,
      },
      {
        id: "leaveType",
        header: "Leave Type",
        cell: ({ row }) => row.original.leaveTypeName,
      },
      {
        // Plain string header + `meta.align`, not a function header returning a
        // right-aligned div: only a string header can become a mobile card
        // label, and "5" with no label next to it is meaningless. See
        // ColumnAlignMeta in ui/responsive-data-table.tsx.
        id: "balance",
        header: "Balance",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.balance}</div>,
      },
    ],
    []
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const balanceTable = useReactTable({
    data: balanceRows ?? [],
    columns: balanceColumns,
    getCoreRowModel: getCoreRowModel(),
    // One row per (employee × leave type) pair, so neither field is unique on
    // its own — this was already the composite React `key`.
    getRowId: (row) => `${row.membershipId}-${row.leaveTypeId}`,
  })

  const usageColumns = React.useMemo<ColumnDef<LeaveUsageSummaryRow>[]>(
    () => [
      {
        id: "leaveType",
        header: "Leave Type",
        cell: ({ row }) => <span className="font-medium">{row.original.leaveTypeName}</span>,
      },
      // Six count columns. Every one keeps a plain *string* header and carries
      // its right-alignment as `meta.align` rather than as a function header:
      // ResponsiveDataTable only promotes a string header to a card label, and
      // six bare integers stacked in a card with no labels would be completely
      // unreadable — this is the widest table in the app and the card
      // transform is the only thing that makes it usable on a phone.
      {
        id: "applied",
        header: "Applied",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.appliedCount}</div>,
      },
      {
        id: "approved",
        header: "Approved",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.approvedCount}</div>,
      },
      {
        id: "rejected",
        header: "Rejected",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.rejectedCount}</div>,
      },
      {
        id: "cancelled",
        header: "Cancelled",
        meta: { align: "right" },
        cell: ({ row }) => (
          <div className="text-right tabular-nums">{row.original.cancelledCount}</div>
        ),
      },
      {
        id: "pending",
        header: "Pending",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.pendingCount}</div>,
      },
      {
        id: "approvedDays",
        header: "Approved Days",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.approvedDays}</div>,
      },
    ],
    []
  )

  const usageTable = useReactTable({
    data: usageRows ?? [],
    columns: usageColumns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.leaveTypeId,
  })

  return (
    <div className="flex flex-col gap-8">
      {/* Four report scoping controls. Below sm they stack full-width — the
          fixed widths below (w-56 / w-28 / w-44) are what the inline desktop
          row needs, and at 375px a flex-wrap of them lands as a ragged
          2-per-line grid with the date inputs clipped. */}
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="flex flex-col gap-2">
          <Label>Department</Label>
          <Select
            value={departmentId || "all"}
            onValueChange={(value) => setDepartmentId(value === "all" || !value ? "" : value)}
            items={[{ label: "Whole company", value: "all" }, ...(departmentOptions ?? []).map((d) => ({ label: d.name, value: d.id }))]}
          >
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Whole company</SelectItem>
              {(departmentOptions ?? []).map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="leave-report-year">Balance year</Label>
          <Input
            id="leave-report-year"
            type="number"
            className="w-full sm:w-28"
            value={leaveYear}
            onChange={(e) => setLeaveYear(Number(e.target.value) || currentYear)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="leave-report-from">Usage from</Label>
          <Input
            id="leave-report-from"
            type="date"
            className="w-full sm:w-44"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="leave-report-to">Usage to</Label>
          <Input
            id="leave-report-to"
            type="date"
            className="w-full sm:w-44"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">Leave balance summary ({leaveYear})</h3>
        {balanceIsError ? (
          <p className="text-sm text-destructive">
            Failed to load balance summary: {balanceError instanceof Error ? balanceError.message : "Unknown error"}
          </p>
        ) : (
          // No pagination: /leave-reports/balance-summary returns the whole
          // scoped result set as a plain array, not a paginated envelope.
          <ResponsiveDataTable
            table={balanceTable}
            columns={balanceColumns}
            isPending={balancePending}
            emptyMessage="No balance data for this scope/year."
            mobileCard={{
              // One row per employee × leave type, so the person is the
              // headline and the type is the qualifier under it.
              title: "employee",
              subtitle: "leaveType",
            }}
          />
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">Leave usage by type</h3>
        {usageIsError ? (
          <p className="text-sm text-destructive">
            Failed to load usage summary: {usageError instanceof Error ? usageError.message : "Unknown error"}
          </p>
        ) : (
          // No pagination: /leave-reports/usage-summary returns one row per
          // leave type as a plain array — a handful of rows at most.
          <ResponsiveDataTable
            table={usageTable}
            columns={usageColumns}
            isPending={usagePending}
            emptyMessage="No applications for this scope/period."
            mobileCard={{
              // The leave type is the only non-numeric column, so it is the
              // headline; the six counts all fall through to `meta`'s default
              // (every remaining column), which is exactly what's wanted here
              // — each one gets its own labelled row instead of being one of
              // seven ~49px columns on a 343px screen.
              title: "leaveType",
            }}
          />
        )}
      </div>
    </div>
  )
}
