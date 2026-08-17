"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { PlusIcon } from "lucide-react"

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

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

  const handleCancel = async (id: string) => {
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
  }

  const leaveTypeName = (id: string) => leaveTypeOptions?.find((lt) => lt.id === id)?.name ?? "Leave"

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
        <div className="overflow-hidden rounded-lg border">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow>
                <TableHead>Leave Type</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Days</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {applicationsPending ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : !applications || applications.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center">
                    You haven&apos;t applied for any leave yet.
                  </TableCell>
                </TableRow>
              ) : (
                applications.items.map((application) => (
                  <TableRow key={application.id}>
                    <TableCell className="font-medium">{leaveTypeName(application.leaveTypeId)}</TableCell>
                    <TableCell>
                      {new Date(application.startDate).toLocaleDateString()}
                      {application.startDate !== application.endDate &&
                        ` – ${new Date(application.endDate).toLocaleDateString()}`}
                    </TableCell>
                    <TableCell>{application.totalDays}</TableCell>
                    <TableCell>
                      <ApprovalStatusBadge status={application.status} />
                    </TableCell>
                    <TableCell className="max-w-64 truncate text-muted-foreground">
                      {application.reason}
                    </TableCell>
                    <TableCell className="text-right">
                      {application.status === "pending" && (
                        <Button variant="outline" size="sm" onClick={() => void handleCancel(application.id)}>
                          Cancel
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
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
