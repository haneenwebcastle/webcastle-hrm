"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"

import type { LeaveApplication, LeaveTransaction } from "@/lib/api"
import { leaveBalancesQueryOptions, leaveTransactionsListQueryOptions } from "@/lib/queries/leave-ledger"
import { leaveApplicationsListQueryOptions } from "@/lib/queries/leave-applications"
import { leaveTypeOptionsQueryOptions } from "@/lib/queries/leave-types"
import { ApprovalStatusBadge } from "@/components/approval-status-badge"
import { LeaveAdjustmentFormDialog } from "@/components/leave-adjustment-form-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"

interface EmployeeLeavePanelProps {
  membershipId: string
  employeeName: string
  companyId?: string
  canAdjust: boolean
}

const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  opening_balance: "Opening balance",
  adjustment: "Manual adjustment",
  accrual: "Accrual",
  carry_forward: "Carry forward",
  leave_taken: "Leave taken",
  leave_cancelled: "Leave cancelled",
  encashment: "Encashment",
}

/**
 * The Leave tab of the Employee detail page — same balances/ledger content
 * as leave-ledger-panel.tsx, but fixed to one already-known membershipId
 * (no search-first Combobox — the caller already navigated to a specific
 * employee) plus a leave-applications history table, which the standalone
 * ledger tool doesn't show at all. "Post Adjustment" reuses
 * leave-adjustment-form-dialog.tsx unchanged.
 */
export function EmployeeLeavePanel({ membershipId, employeeName, companyId, canAdjust }: EmployeeLeavePanelProps) {
  const [adjustOpen, setAdjustOpen] = React.useState(false)
  const currentYear = new Date().getFullYear()

  const { data: leaveTypeOptions = [] } = useQuery(leaveTypeOptionsQueryOptions(companyId))

  const { data: balances, isPending: balancesPending } = useQuery(
    leaveBalancesQueryOptions({ membershipId, companyId })
  )

  const { data: transactions, isPending: transactionsPending } = useQuery(
    leaveTransactionsListQueryOptions({ membershipId, companyId, page: 1, limit: 10 })
  )

  const { data: applications, isPending: applicationsPending } = useQuery(
    leaveApplicationsListQueryOptions({ membershipId, companyId, page: 1, limit: 10 })
  )

  // useCallback so the two `columns` useMemos below don't rebuild on every
  // render just because this closure is re-created.
  const leaveTypeName = React.useCallback(
    (id: string) => leaveTypeOptions.find((lt) => lt.id === id)?.name ?? "Leave",
    [leaveTypeOptions]
  )

  const applicationColumns = React.useMemo<ColumnDef<LeaveApplication>[]>(
    () => [
      {
        id: "leaveType",
        header: "Leave Type",
        cell: ({ row }) => leaveTypeName(row.original.leaveTypeId),
      },
      {
        id: "dates",
        header: "Dates",
        cell: ({ row }) => (
          <span className="text-sm">
            {row.original.startDate.slice(0, 10)}
            {row.original.startDate.slice(0, 10) !== row.original.endDate.slice(0, 10)
              ? ` → ${row.original.endDate.slice(0, 10)}`
              : ""}
          </span>
        ),
      },
      {
        id: "days",
        header: "Days",
        cell: ({ row }) => row.original.totalDays,
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => <ApprovalStatusBadge status={row.original.status} />,
      },
      {
        id: "reason",
        header: "Reason",
        cell: ({ row }) => (
          <div className="max-w-64 truncate text-muted-foreground">{row.original.reason}</div>
        ),
      },
    ],
    [leaveTypeName]
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const applicationsTable = useReactTable({
    data: applications?.items ?? [],
    columns: applicationColumns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (application) => application.id,
  })

  const ledgerColumns = React.useMemo<ColumnDef<LeaveTransaction>[]>(
    () => [
      {
        id: "date",
        header: "Date",
        cell: ({ row }) => new Date(row.original.createdAt).toLocaleDateString(),
      },
      {
        id: "leaveType",
        header: "Leave Type",
        cell: ({ row }) => leaveTypeName(row.original.leaveTypeId),
      },
      {
        id: "entry",
        header: "Entry",
        cell: ({ row }) =>
          TRANSACTION_TYPE_LABELS[row.original.transactionType] ?? row.original.transactionType,
      },
      {
        id: "amount",
        header: "Amount",
        cell: ({ row }) => (
          <span className={row.original.amount < 0 ? "text-destructive" : "text-emerald-600"}>
            {row.original.amount > 0 ? `+${row.original.amount}` : row.original.amount}
          </span>
        ),
      },
      {
        id: "year",
        header: "Year",
        cell: ({ row }) => row.original.leaveYear,
      },
      {
        id: "note",
        header: "Note",
        cell: ({ row }) => (
          <div className="max-w-64 truncate text-muted-foreground">{row.original.note ?? "—"}</div>
        ),
      },
    ],
    [leaveTypeName]
  )

  const ledgerTable = useReactTable({
    data: transactions?.items ?? [],
    columns: ledgerColumns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (txn) => txn.id,
  })

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-muted-foreground">Balance ({currentYear})</h3>
        {canAdjust && (
          <Button size="sm" onClick={() => setAdjustOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            Post Adjustment
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {balancesPending ? (
          <p className="text-sm text-muted-foreground">Loading balances…</p>
        ) : !balances || balances.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No leave balance has been set up for this employee yet — post an opening balance above.
          </p>
        ) : (
          balances.map((balance) => (
            <Card key={balance.id}>
              <CardHeader className="pb-2">
                <CardDescription>{leaveTypeName(balance.leaveTypeId)}</CardDescription>
                <CardTitle className="text-2xl">{balance.balance}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">days available</CardContent>
            </Card>
          ))
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium text-muted-foreground">Recent Applications</h3>
        {/* No pagination: this is the 10 most recent applications only (see the
            `limit: 10` above) — the full history lives on the Leave
            Applications screen. */}
        <ResponsiveDataTable
          table={applicationsTable}
          columns={applicationColumns}
          isPending={applicationsPending}
          emptyMessage="No leave applications yet."
          mobileCard={{
            // The employee is already fixed by the page, so the leave type is
            // what distinguishes one application from the next.
            title: "leaveType",
            // The date range is the second thing you look for, and it reads as
            // one line under the type rather than as a label/value row.
            subtitle: "dates",
          }}
        />
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium text-muted-foreground">Ledger History</h3>
        {/* No pagination: 10 most recent transactions only (see `limit: 10`
            above) — the full ledger lives on the Leave Ledger screen. */}
        <ResponsiveDataTable
          table={ledgerTable}
          columns={ledgerColumns}
          isPending={transactionsPending}
          emptyMessage="No ledger entries yet."
          mobileCard={{
            // "Opening balance" / "Accrual" / "Leave taken" is what tells two
            // consecutive ledger rows apart — the date and the leave type both
            // repeat down the column.
            title: "entry",
            subtitle: "date",
          }}
        />
      </div>

      {adjustOpen && (
        <LeaveAdjustmentFormDialog
          membershipId={membershipId}
          employeeName={employeeName}
          leaveTypeOptions={leaveTypeOptions}
          initialLeaveTypeId={null}
          companyId={companyId}
          onOpenChange={setAdjustOpen}
        />
      )}
    </div>
  )
}
