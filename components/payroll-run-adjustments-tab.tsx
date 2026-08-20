"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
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
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"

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

  // useCallback so the columns useMemo below has a stable dependency, same
  // shape as employees-table.tsx / work-types-table.tsx.
  const handleDelete = React.useCallback(
    async (adjustment: PayrollAdjustment) => {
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
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const columns = React.useMemo<ColumnDef<PayrollAdjustment>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <span className="font-medium">
            {nameByMembershipId.get(row.original.membershipId) ?? row.original.membershipId}
          </span>
        ),
      },
      {
        id: "type",
        header: "Type",
        cell: ({ row }) => TYPE_LABELS[row.original.type] ?? row.original.type,
      },
      {
        id: "label",
        header: "Label",
        cell: ({ row }) => row.original.label,
      },
      {
        id: "amount",
        // String header, right-alignment on the cell — a function header would
        // leave this currency figure unlabelled in the mobile card, and "some
        // amount" with no label is worse than a slightly plainer <th>.
        header: "Amount",
        cell: ({ row }) => (
          <div className="text-right">{formatMinorUnits(row.original.amountMinorUnits)}</div>
        ),
      },
      {
        id: "taxable",
        header: "Taxable",
        cell: ({ row }) => (
          <Badge variant={row.original.taxable ? "default" : "secondary"}>
            {row.original.taxable ? "Yes" : "No"}
          </Badge>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const adjustment = row.original
          if (!canMutate) return null
          return (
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
          )
        },
      },
    ],
    [nameByMembershipId, canMutate, frozen, handleDelete]
  )

  const items = data?.items ?? []
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load adjustments: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Stacks below sm: the blurb and the Add button share ~343px on a phone
          otherwise, and `justify-between` shrinks the button rather than
          wrapping the text. No ListToolbar here — this tab has no search or
          filter row for one to hold. */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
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

      {/* No TablePagination: this list is fetched with `limit: 100` in one go
          (see listParams above) and has no page state to drive one. */}
      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        emptyMessage="No adjustments for this period."
        mobileCard={{
          // Adjustments are read "who got what", so the employee is the
          // headline and the adjustment's own label is the second line.
          title: "employee",
          subtitle: "label",
          actions: "actions",
          // Amount stays a labelled meta row rather than a headline figure —
          // one card can hold several adjustments' worth of context and
          // label:value keeps the currency string on its own line.
          meta: ["type", "amount", "taxable"],
        }}
      />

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
