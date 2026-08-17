"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { LeaveBalance, LeaveDayPortion, LeaveType } from "@/lib/api"
import { submitLeaveApplicationAction } from "@/app/dashboard/leave-applications/actions"
import { leaveApplicationKeys } from "@/lib/queries/leave-applications"
import { leaveLedgerKeys } from "@/lib/queries/leave-ledger"
import { cn } from "@/lib/utils"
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

interface LeaveApplicationFormDialogProps {
  companyId?: string
  leaveTypes: LeaveType[]
  balances: LeaveBalance[]
  onOpenChange: (open: boolean) => void
}

const DAY_PORTION_OPTIONS: { label: string; value: LeaveDayPortion }[] = [
  { label: "Full day(s)", value: "full" },
  { label: "Half day", value: "half" },
]

const UNIT_LABEL: Record<LeaveType["unitGranularity"], string> = {
  full_day: "Full day",
  half_day: "Half day",
  hourly: "Hourly",
}

/**
 * One selectable "plan card" in the Leave Type picker below — same visual
 * language as the toggle-button selected state elsewhere in this app
 * (border-primary + a subtle primary tint when active), just built as a
 * full Card instead of a single line, since the whole point is to surface
 * the balance/cap/paid info an employee needs to decide between types
 * instead of hiding it behind a plain dropdown they'd have to look up
 * elsewhere first.
 */
function LeaveTypeCard({
  leaveType,
  balance,
  selected,
  onSelect,
}: {
  leaveType: LeaveType
  balance: number | null
  selected: boolean
  onSelect: () => void
}) {
  // No balance row at all (untracked type — no accrual/entitlement ever
  // configured, e.g. Unpaid Leave) reads as "not tracked," not "0
  // available" — those mean very different things to an employee deciding
  // whether they can apply.
  const isUntracked = leaveType.accrualFrequency === "none" && leaveType.annualEntitlement === 0
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex flex-col gap-2 rounded-lg border p-3 text-left transition-colors",
        selected
          ? "border-primary bg-primary/5 ring-1 ring-primary"
          : "border-border hover:bg-muted/50"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{leaveType.name}</span>
        {leaveType.code && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {leaveType.code}
          </span>
        )}
      </div>
      <div>
        <span className="text-2xl font-semibold tabular-nums">
          {isUntracked ? "—" : balance ?? 0}
        </span>
        <span className="ml-1 text-xs text-muted-foreground">
          {isUntracked ? "not balance-tracked" : "day(s) available"}
        </span>
      </div>
      <div className="flex flex-wrap gap-1 text-[11px] text-muted-foreground">
        <span className="rounded-full border px-2 py-0.5">{leaveType.isPaid ? "Paid" : "Unpaid"}</span>
        <span className="rounded-full border px-2 py-0.5">{UNIT_LABEL[leaveType.unitGranularity]}</span>
        {leaveType.monthlyUsageCap > 0 && (
          <span className="rounded-full border px-2 py-0.5">Max {leaveType.monthlyUsageCap}/month</span>
        )}
        {!leaveType.requiresApproval && (
          <span className="rounded-full border px-2 py-0.5">Auto-approved</span>
        )}
      </div>
    </button>
  )
}

export function LeaveApplicationFormDialog({
  companyId,
  leaveTypes,
  balances,
  onOpenChange,
}: LeaveApplicationFormDialogProps) {
  const queryClient = useQueryClient()
  const [leaveTypeId, setLeaveTypeId] = React.useState(leaveTypes[0]?.id ?? "")
  const balanceByTypeId = React.useMemo(
    () => new Map(balances.map((b) => [b.leaveTypeId, b.balance])),
    [balances]
  )
  const [startDate, setStartDate] = React.useState("")
  const [endDate, setEndDate] = React.useState("")
  const [dayPortion, setDayPortion] = React.useState<LeaveDayPortion>("full")
  const [reason, setReason] = React.useState("")
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const submitMutation = useMutation({
    mutationFn: (data: {
      leaveTypeId: string
      startDate: string
      endDate: string
      dayPortion?: LeaveDayPortion
      reason: string
    }) => submitLeaveApplicationAction(data, companyId),
  })

  // A half-day leave can only span one day (see leave-application.mongoose.ts's
  // startDate/endDate comment) — keep endDate locked to startDate whenever
  // dayPortion is "half" so the request the backend receives is always valid.
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (dayPortion === "half" && startDate) setEndDate(startDate)
  }, [dayPortion, startDate])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!leaveTypeId) {
      setFieldError("Select a leave type")
      return
    }
    if (!startDate || !endDate) {
      setFieldError("Select a date range")
      return
    }
    if (endDate < startDate) {
      setFieldError("End date can't be before start date")
      return
    }
    if (reason.trim().length < 1) {
      setFieldError("A reason is required")
      return
    }
    setFieldError(null)

    const result = await submitMutation.mutateAsync({
      leaveTypeId,
      startDate,
      endDate: dayPortion === "half" ? startDate : endDate,
      dayPortion,
      reason: reason.trim(),
    })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success("Leave application submitted")
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: leaveApplicationKeys.all }),
      queryClient.invalidateQueries({ queryKey: leaveLedgerKeys.all }),
    ])
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Apply for Leave</DialogTitle>
          <DialogDescription>
            Submitted to your reporting manager for approval, unless your company has configured a
            different approval chain.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label>Leave Type</Label>
            {leaveTypes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active leave types are configured for this company.</p>
            ) : (
              <div role="radiogroup" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {leaveTypes.map((lt) => (
                  <LeaveTypeCard
                    key={lt.id}
                    leaveType={lt}
                    balance={balanceByTypeId.get(lt.id) ?? null}
                    selected={leaveTypeId === lt.id}
                    onSelect={() => setLeaveTypeId(lt.id)}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <Label>Duration</Label>
            <Select
              value={dayPortion}
              onValueChange={(value) => setDayPortion(value as LeaveDayPortion)}
              items={DAY_PORTION_OPTIONS}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAY_PORTION_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Label htmlFor="leave-app-start-date">{dayPortion === "half" ? "Date" : "Start date"}</Label>
              <Input
                id="leave-app-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            {dayPortion === "full" && (
              <div className="flex flex-col gap-3">
                <Label htmlFor="leave-app-end-date">End date</Label>
                <Input
                  id="leave-app-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <Label htmlFor="leave-app-reason">Reason</Label>
            <Textarea id="leave-app-reason" value={reason} onChange={(e) => setReason(e.target.value)} required />
          </div>

          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={submitMutation.isPending}>
            {submitMutation.isPending ? "Submitting…" : "Submit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
