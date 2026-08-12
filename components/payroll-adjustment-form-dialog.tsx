"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { PayrollAdjustment, PayrollAdjustmentType } from "@/lib/api"
import {
  createPayrollAdjustmentAction,
  updatePayrollAdjustmentAction,
} from "@/app/dashboard/payroll-runs/actions"
import { payrollAdjustmentKeys } from "@/lib/queries/payroll-adjustments"
import { allMembershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const TYPE_OPTIONS: { label: string; value: PayrollAdjustmentType }[] = [
  { label: "Bonus", value: "bonus" },
  { label: "Incentive", value: "incentive" },
  { label: "Reimbursement", value: "reimbursement" },
  { label: "Deduction", value: "deduction" },
]

interface PayrollAdjustmentFormDialogProps {
  mode: "create" | "edit"
  adjustment?: PayrollAdjustment
  yearMonth: string
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function PayrollAdjustmentFormDialog({
  mode,
  adjustment,
  yearMonth,
  companyId,
  onOpenChange,
}: PayrollAdjustmentFormDialogProps) {
  const queryClient = useQueryClient()
  const [membershipId, setMembershipId] = React.useState(adjustment?.membershipId ?? "")
  const [type, setType] = React.useState<PayrollAdjustmentType>(adjustment?.type ?? "bonus")
  const [label, setLabel] = React.useState(adjustment?.label ?? "")
  // Users think in rupees, the API wants paise — this input stays a decimal
  // rupee string and gets ×100'd right before the request, ÷100'd when
  // pre-filling an edit, same "never make the user type paise" rule the task
  // called out.
  const [amountRupees, setAmountRupees] = React.useState(
    adjustment ? (adjustment.amountMinorUnits / 100).toFixed(2) : ""
  )
  const [taxable, setTaxable] = React.useState(adjustment?.taxable ?? false)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  // allMembershipsListQueryOptions pages through the backend's 100-row max
  // `limit` (a single `limit: 500` request 422s) so the employee picker
  // covers every membership regardless of company size.
  const { data: membershipsData } = useQuery(allMembershipsListQueryOptions({ companyId }))
  const memberships = membershipsData ?? []

  const createMutation = useMutation({
    mutationFn: (data: {
      membershipId: string
      yearMonth: string
      type: PayrollAdjustmentType
      label: string
      amountMinorUnits: number
      taxable: boolean
    }) => createPayrollAdjustmentAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      type?: PayrollAdjustmentType
      label?: string
      amountMinorUnits?: number
      taxable?: boolean
    }) => updatePayrollAdjustmentAction(adjustment?.id ?? "", data, companyId),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (mode === "create" && !membershipId) {
      setFieldError("Choose an employee")
      return
    }
    if (label.trim().length < 2) {
      setFieldError("Label must be at least 2 characters")
      return
    }
    const rupees = Number(amountRupees)
    if (!amountRupees || Number.isNaN(rupees) || rupees <= 0) {
      setFieldError("Enter a valid amount")
      return
    }
    setFieldError(null)
    const amountMinorUnits = Math.round(rupees * 100)

    const result =
      mode === "create"
        ? await createMutation.mutateAsync({
            membershipId,
            yearMonth,
            type,
            label: label.trim(),
            amountMinorUnits,
            taxable,
          })
        : await updateMutation.mutateAsync({ type, label: label.trim(), amountMinorUnits, taxable })

    if ("error" in result) {
      // The backend 409s any adjustment mutation once that period's run is
      // approved/released (frozen period) — surface that distinctly even
      // though the "Add Adjustment" button is also proactively disabled in
      // that state, since an edit/delete on an existing row could still race
      // with someone else approving the run.
      if (result.statusCode === 409) {
        toast.error("This period's payroll run is already approved or released and can't be changed.")
      } else {
        toast.error(result.error)
      }
      return
    }

    toast.success(mode === "create" ? "Adjustment added" : "Adjustment updated")
    await queryClient.invalidateQueries({ queryKey: payrollAdjustmentKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Adjustment" : "Edit Adjustment"}</DialogTitle>
          <DialogDescription>
            A one-off bonus, incentive, reimbursement, or deduction folded into this period&apos;s payroll
            at calculate time.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          {mode === "create" && (
            <div className="flex flex-col gap-3">
              <Label>Employee</Label>
              <Select
                value={membershipId}
                onValueChange={(value) => setMembershipId(value ?? "")}
                items={memberships.map((m) => ({ label: m.employeeName, value: m.id }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select an employee" />
                </SelectTrigger>
                <SelectContent>
                  {memberships.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.employeeName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-3">
            <Label>Type</Label>
            <Select value={type} onValueChange={(value) => setType(value as PayrollAdjustmentType)} items={TYPE_OPTIONS}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="payroll-adjustment-label">Label</Label>
            <Input
              id="payroll-adjustment-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Diwali Bonus, Travel Reimbursement"
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="payroll-adjustment-amount">Amount (₹)</Label>
            <Input
              id="payroll-adjustment-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
              required
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="payroll-adjustment-taxable"
              checked={taxable}
              onCheckedChange={(checked) => setTaxable(checked === true)}
            />
            <Label htmlFor="payroll-adjustment-taxable" className="font-normal">
              Taxable
            </Label>
          </div>
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
