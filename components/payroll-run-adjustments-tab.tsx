"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import type { PayrollAdjustment, PayrollRunStatus } from "@/lib/api"
import { deletePayrollAdjustmentAction } from "@/app/dashboard/payroll-runs/actions"
import { formatMinorUnits } from "@/lib/format-money"
import { payrollAdjustmentKeys, payrollAdjustmentsListQueryOptions } from "@/lib/queries/payroll-adjustments"
import { allMembershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { useConfirm } from "@/components/providers/confirm-provider"
import { PayrollAdjustmentFormDialog } from "@/components/payroll-adjustment-form-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const TYPE_LABELS: Record<string, string> = {
  bonus: "Bonus",
  incentive: "Incentive",
  reimbursement: "Reimbursement",
  deduction: "Deduction",
}

interface PayrollRunAdjustmentsTabProps {
  yearMonth: string
  status: PayrollRunStatus
  companyId?: string
  canMutate: boolean
}

export function PayrollRunAdjustmentsTab({
  yearMonth,
  status,
  companyId,
  canMutate,
}: PayrollRunAdjustmentsTabProps) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [dialogState, setDialogState] = React.useState<
    { mode: "create" } | { mode: "edit"; adjustment: PayrollAdjustment } | null
  >(null)

  // The backend rejects (409) any adjustment create/edit/delete once this
  // period's run is approved/released (a "frozen period") — proactively
  // disabling Add here matches that rule instead of letting the user hit an
  // avoidable error every time.
  const frozen = status === "approved" || status === "released"

  const listParams = { companyId, yearMonth, limit: 100 }
  const { data, isPending, isError, error } = useQuery(payrollAdjustmentsListQueryOptions(listParams))
  // allMembershipsListQueryOptions pages through the backend's 100-row max
  // `limit` (a single `limit: 500` request 422s) so this resolves every
  // membershipId regardless of company size.
  const { data: memberships } = useQuery(allMembershipsListQueryOptions({ companyId }))

  const nameByMembershipId = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const membership of memberships ?? []) {
      map.set(membership.id, membership.employeeName)
    }
    return map
  }, [memberships])

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deletePayrollAdjustmentAction(id, companyId),
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: payrollAdjustmentKeys.all })

  const handleDelete = async (adjustment: PayrollAdjustment) => {
    const confirmed = await confirm({
      title: `Delete "${adjustment.label}"?`,
      description: "This can't be undone.",
      confirmLabel: "Delete",
      variant: "destructive",
    })
    if (!confirmed) return
    const result = await deleteMutation.mutateAsync(adjustment.id)
    if ("error" in result) {
      if (result.statusCode === 409) {
        toast.error("This period's payroll run is already approved or released and can't be changed.")
      } else {
        toast.error(result.error)
      }
      return
    }
    toast.success("Adjustment deleted")
    await invalidate()
  }

  const items = data?.items ?? []

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load adjustments: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Bonuses, incentives, reimbursements, and deductions for this period, applied at calculate time.
        </p>
        {canMutate && (
          <div className="flex flex-col items-end gap-1">
            <Button size="sm" disabled={frozen} onClick={() => setDialogState({ mode: "create" })}>
              <PlusIcon data-icon="inline-start" />
              Add Adjustment
            </Button>
            {frozen && (
              <span className="text-xs text-muted-foreground">
                This run is {status} — adjustments can no longer be changed.
              </span>
            )}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Label</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Taxable</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  No adjustments for this period.
                </TableCell>
              </TableRow>
            ) : (
              items.map((adjustment) => (
                <TableRow key={adjustment.id}>
                  <TableCell className="font-medium">
                    {nameByMembershipId.get(adjustment.membershipId) ?? adjustment.membershipId}
                  </TableCell>
                  <TableCell>{TYPE_LABELS[adjustment.type] ?? adjustment.type}</TableCell>
                  <TableCell>{adjustment.label}</TableCell>
                  <TableCell>{formatMinorUnits(adjustment.amountMinorUnits)}</TableCell>
                  <TableCell>
                    <Badge variant={adjustment.taxable ? "default" : "secondary"}>
                      {adjustment.taxable ? "Yes" : "No"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {canMutate && (
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
                        >
                          <EllipsisVerticalIcon />
                          <span className="sr-only">Open menu</span>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                          <DropdownMenuItem
                            disabled={frozen}
                            onClick={() => setDialogState({ mode: "edit", adjustment })}
                          >
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            disabled={frozen}
                            onClick={() => void handleDelete(adjustment)}
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {dialogState && (
        <PayrollAdjustmentFormDialog
          mode={dialogState.mode}
          adjustment={dialogState.mode === "edit" ? dialogState.adjustment : undefined}
          yearMonth={yearMonth}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setDialogState(null)
          }}
        />
      )}
    </div>
  )
}
