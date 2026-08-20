"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { LeaveAdjustmentTransactionType } from "@/lib/api"
import { postLeaveAdjustmentAction } from "@/app/dashboard/leave-ledger/actions"
import { leaveLedgerKeys } from "@/lib/queries/leave-ledger"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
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

interface LeaveAdjustmentFormDialogProps {
  membershipId: string
  employeeName: string
  leaveTypeOptions: { id: string; name: string; code?: string }[]
  // Preselects whichever leave type the admin was already filtering the
  // ledger by when they clicked "Post Adjustment" — saves a redundant pick
  // in the common case (already looking at one leave type's balance/history).
  initialLeaveTypeId?: string | null
  companyId?: string
  onOpenChange: (open: boolean) => void
}

const TRANSACTION_TYPE_OPTIONS: { label: string; value: LeaveAdjustmentTransactionType; hint: string }[] = [
  {
    label: "Opening balance",
    value: "opening_balance",
    hint: "Initial balance for a leave year — typically posted once when an employee joins or a leave type is rolled out.",
  },
  {
    label: "Manual adjustment",
    value: "adjustment",
    hint: "A one-off correction — e.g. fixing a balance that drifted, or a policy exception.",
  },
  {
    label: "Accrual",
    value: "accrual",
    hint: "A manually-posted accrual credit, for leave types not on the automatic accrual schedule.",
  },
  {
    label: "Carry forward",
    value: "carry_forward",
    hint: "Days carried over from the previous leave year.",
  },
]

const CURRENT_YEAR = new Date().getFullYear()

/**
 * Posts one entry to the append-only leave ledger via POST
 * /leave-transactions/adjust ("leave.adjust" permission). Deliberately
 * separate from the Leave Application flow — this bypasses apply/approve
 * entirely, so it's meant for admin-only balance setup/correction, not for
 * an employee "taking" leave (leave_taken transactions are only ever
 * produced by approving a LeaveApplication, never posted here).
 *
 * The signed `amount` the backend expects is assembled from two friendlier
 * inputs (a Credit/Debit direction + a positive magnitude) rather than
 * asking the admin to type a negative number themselves — one fewer way to
 * get this wrong when the whole point of the screen is fixing balance
 * mistakes, not creating new ones.
 */
export function LeaveAdjustmentFormDialog({
  membershipId,
  employeeName,
  leaveTypeOptions,
  initialLeaveTypeId,
  companyId,
  onOpenChange,
}: LeaveAdjustmentFormDialogProps) {
  const queryClient = useQueryClient()
  const [leaveTypeId, setLeaveTypeId] = React.useState<string | null>(initialLeaveTypeId ?? null)
  const [transactionType, setTransactionType] = React.useState<LeaveAdjustmentTransactionType>("opening_balance")
  const [direction, setDirection] = React.useState<"credit" | "debit">("credit")
  const [magnitude, setMagnitude] = React.useState("")
  const [leaveYear, setLeaveYear] = React.useState(String(CURRENT_YEAR))
  const [note, setNote] = React.useState("")
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const adjustMutation = useMutation({
    mutationFn: (data: {
      membershipId: string
      leaveTypeId: string
      transactionType: LeaveAdjustmentTransactionType
      amount: number
      leaveYear?: number
      note?: string
    }) => postLeaveAdjustmentAction(data, companyId),
  })

  const selectedTypeHint = TRANSACTION_TYPE_OPTIONS.find((o) => o.value === transactionType)?.hint

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFieldError(null)

    if (!leaveTypeId) {
      setFieldError("Choose a leave type")
      return
    }
    const parsedMagnitude = Number(magnitude)
    if (!magnitude || Number.isNaN(parsedMagnitude) || parsedMagnitude <= 0) {
      setFieldError("Enter a number of days greater than 0")
      return
    }
    const parsedYear = Number(leaveYear)
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2200) {
      setFieldError("Enter a valid leave year")
      return
    }

    const amount = direction === "credit" ? parsedMagnitude : -parsedMagnitude
    const result = await adjustMutation.mutateAsync({
      membershipId,
      leaveTypeId,
      transactionType,
      amount,
      leaveYear: parsedYear,
      note: note.trim() || undefined,
    })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(
      `${direction === "credit" ? "Credited" : "Debited"} ${parsedMagnitude} day(s) ${
        direction === "credit" ? "to" : "from"
      } ${employeeName}'s balance — new balance: ${result.adjustment.balance.balance}`
    )
    await queryClient.invalidateQueries({ queryKey: leaveLedgerKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Post Leave Adjustment — {employeeName}</DialogTitle>
          <DialogDescription>
            Adds a manual entry to the leave ledger and recomputes this employee&apos;s balance. This is
            append-only — to undo a mistake, post an offsetting entry rather than editing history.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label>Leave Type</Label>
            <Select
              value={leaveTypeId ?? undefined}
              onValueChange={(value) => setLeaveTypeId(value ?? null)}
              items={leaveTypeOptions.map((lt) => ({ label: lt.name, value: lt.id }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a leave type" />
              </SelectTrigger>
              <SelectContent>
                {leaveTypeOptions.map((lt) => (
                  <SelectItem key={lt.id} value={lt.id}>
                    {lt.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-3">
            <Label>Entry type</Label>
            <Select
              value={transactionType}
              onValueChange={(value) => setTransactionType(value as LeaveAdjustmentTransactionType)}
              items={TRANSACTION_TYPE_OPTIONS}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRANSACTION_TYPE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedTypeHint && <p className="text-xs text-muted-foreground">{selectedTypeHint}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-3">
              <Label>Direction</Label>
              <Select
                value={direction}
                onValueChange={(value) => setDirection(value as "credit" | "debit")}
                items={[
                  { label: "Credit (add days)", value: "credit" },
                  { label: "Debit (remove days)", value: "debit" },
                ]}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="credit">Credit (add days)</SelectItem>
                  <SelectItem value="debit">Debit (remove days)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="leave-adjustment-amount">Days</Label>
              <Input
                id="leave-adjustment-amount"
                type="number"
                min={0}
                step={0.5}
                value={magnitude}
                onChange={(e) => setMagnitude(e.target.value)}
                placeholder="e.g. 12"
                required
              />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <Label htmlFor="leave-adjustment-year">Leave year</Label>
            <Input
              id="leave-adjustment-year"
              type="number"
              min={2000}
              max={2200}
              className="max-w-32"
              value={leaveYear}
              onChange={(e) => setLeaveYear(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-3">
            <Label htmlFor="leave-adjustment-note">Note (optional)</Label>
            <Textarea
              id="leave-adjustment-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why this entry is being posted — visible in the ledger history."
            />
          </div>

          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={adjustMutation.isPending}>
            {adjustMutation.isPending ? "Posting…" : "Post Entry"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
