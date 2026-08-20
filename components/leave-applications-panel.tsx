"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { PlusIcon } from "lucide-react"

import type { LeaveApplication } from "@/lib/api"
import { cancelLeaveApplicationAction } from "@/app/dashboard/leave-applications/actions"
import { leaveApplicationKeys, leaveApplicationsListQueryOptions } from "@/lib/queries/leave-applications"
import { leaveLedgerKeys, leaveBalancesQueryOptions } from "@/lib/queries/leave-ledger"
import { leaveTypesListQueryOptions } from "@/lib/queries/leave-types"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { useConfirm } from "@/components/providers/confirm-provider"
import { ApprovalStatusBadge } from "@/components/approval-status-badge"
import { LeaveApplicationFormDialog } from "@/components/leave-application-form-dialog"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"

interface LeaveApplicationsPanelProps {
  initialCompanyId?: string
}

export function LeaveApplicationsPanel({ initialCompanyId }: LeaveApplicationsPanelProps) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const companyId = useActiveCompanyId(initialCompanyId)
  const [applyOpen, setApplyOpen] = React.useState(false)

  const currentYear = new Date().getFullYear()

  const { data: balances, isPending: balancesPending } = useQuery(
    leaveBalancesQueryOptions({ companyId })
  )
  // Full LeaveType records (not just {id, name, code}) — the Apply for Leave
  // dialog's card picker needs annualEntitlement/monthlyUsageCap/
  // unitGranularity/isPaid to actually show something useful per card, which
  // the old trimmed "options" endpoint never returned. isActive: true only —
  // an employee shouldn't be able to apply against a retired leave type.
  const { data: leaveTypesPage } = useQuery(
    leaveTypesListQueryOptions({ companyId, isActive: true, limit: 100 })
  )
  const leaveTypeOptions = leaveTypesPage?.items
  const { data: applications, isPending: applicationsPending } = useQuery(
    leaveApplicationsListQueryOptions({ companyId, page: 1, limit: 20 })
  )

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelLeaveApplicationAction(id),
  })

  const handleCancel = React.useCallback(
    async (id: string) => {
      const confirmed = await confirm({
        title: "Cancel this leave application?",
        description: "If it was already approved, the days will be credited back to your balance.",
        confirmLabel: "Cancel application",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await cancelMutation.mutateAsync(id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Leave application cancelled")
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: leaveApplicationKeys.all }),
        queryClient.invalidateQueries({ queryKey: leaveLedgerKeys.all }),
      ])
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cancelMutation]
  )

  // useCallback so the `columns` useMemo below doesn't rebuild on every render
  // just because this closure is re-created.
  const leaveTypeName = React.useCallback(
    (id: string) => leaveTypeOptions?.find((lt) => lt.id === id)?.name ?? "Leave",
    [leaveTypeOptions]
  )

  const columns = React.useMemo<ColumnDef<LeaveApplication>[]>(
    () => [
      {
        id: "leaveType",
        header: "Leave Type",
        cell: ({ row }) => (
          <span className="font-medium">{leaveTypeName(row.original.leaveTypeId)}</span>
        ),
      },
      {
        id: "dates",
        header: "Dates",
        cell: ({ row }) => (
          <>
            {new Date(row.original.startDate).toLocaleDateString()}
            {row.original.startDate !== row.original.endDate &&
              ` – ${new Date(row.original.endDate).toLocaleDateString()}`}
          </>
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
      {
        // Header-less on purpose — it was the trailing `<TableHead />` before
        // this became a ColumnDef.
        id: "actions",
        cell: ({ row }) => (
          <div className="text-right">
            {row.original.status === "pending" && (
              <Button variant="outline" size="sm" onClick={() => void handleCancel(row.original.id)}>
                Cancel
              </Button>
            )}
          </div>
        ),
      },
    ],
    [leaveTypeName, handleCancel]
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: applications?.items ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (application) => application.id,
  })

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">My Leave Balance ({currentYear})</h2>
        <Button size="sm" onClick={() => setApplyOpen(true)}>
          <PlusIcon data-icon="inline-start" />
          Apply for Leave
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {balancesPending ? (
          <p className="text-sm text-muted-foreground">Loading balances…</p>
        ) : !balances || balances.length === 0 ? (
          <p className="text-sm text-muted-foreground">No leave balance has been set up for you yet.</p>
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
        <h2 className="text-lg font-semibold">My Applications</h2>
        {/* No pagination: this is the caller's own applications at `limit: 20`
            on a single page, which is what it has always fetched. */}
        <ResponsiveDataTable
          table={table}
          columns={columns}
          isPending={applicationsPending}
          emptyMessage="You haven't applied for any leave yet."
          mobileCard={{
            // Every row is the same employee (this is the self-service view),
            // so the leave type is the row's identity.
            title: "leaveType",
            // The date range is the second thing you look for, and it reads as
            // one line under the type rather than as a label/value row.
            subtitle: "dates",
            // "Cancel" only renders for pending rows, so on every other card
            // this slot is simply empty — no placeholder needed.
            actions: "actions",
          }}
        />
      </div>

      {applyOpen && (
        <LeaveApplicationFormDialog
          companyId={companyId}
          leaveTypes={leaveTypeOptions ?? []}
          balances={balances ?? []}
          onOpenChange={setApplyOpen}
        />
      )}
    </div>
  )
}
