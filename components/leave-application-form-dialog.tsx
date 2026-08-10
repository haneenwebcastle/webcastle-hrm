"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { LeaveDayPortion } from "@/lib/api"
import { submitLeaveApplicationAction } from "@/app/dashboard/leave-applications/actions"
import { leaveApplicationKeys } from "@/lib/queries/leave-applications"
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

interface LeaveApplicationFormDialogProps {
  companyId?: string
  leaveTypeOptions: { id: string; name: string; code?: string }[]
  onOpenChange: (open: boolean) => void
}

const DAY_PORTION_OPTIONS: { label: string; value: LeaveDayPortion }[] = [
  { label: "Full day(s)", value: "full" },
  { label: "Half day", value: "half" },
]

export function LeaveApplicationFormDialog({
  companyId,
  leaveTypeOptions,
  onOpenChange,
}: LeaveApplicationFormDialogProps) {
  const queryClient = useQueryClient()
  const [leaveTypeId, setLeaveTypeId] = React.useState(leaveTypeOptions[0]?.id ?? "")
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
      <DialogContent className="sm:max-w-lg">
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
            <Select value={leaveTypeId} onValueChange={setLeaveTypeId} items={leaveTypeOptions.map((lt) => ({ label: lt.name, value: lt.id }))}>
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
