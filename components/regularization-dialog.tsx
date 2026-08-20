"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { AttendanceStatus } from "@/lib/api"
import { submitRegularizationRequestAction } from "@/app/dashboard/attendance/actions"
import { attendanceKeys } from "@/lib/queries/attendance"
import { attendanceRegularizationKeys } from "@/lib/queries/attendance-regularizations"
import { attendanceReasonOptionsQueryOptions } from "@/lib/queries/attendance-reasons"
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

const NO_REASON = "__none__"

const STATUS_OPTIONS: { label: string; value: AttendanceStatus }[] = [
  { label: "Present", value: "present" },
  { label: "Half Day", value: "half_day" },
  { label: "Absent", value: "absent" },
  { label: "On Leave", value: "on_leave" },
]

interface RegularizationDialogProps {
  date: string
  companyId?: string
  onOpenChange: (open: boolean) => void
}

/**
 * Self-service correction request — Dialog (not Sheet), same pattern as
 * employee-tag-form-dialog.tsx. Prefilled with the attendance row's date
 * (passed in by attendance-table.tsx's "Request regularization" row action).
 */
export function RegularizationDialog({ date, companyId, onOpenChange }: RegularizationDialogProps) {
  const queryClient = useQueryClient()
  const [requestedStatus, setRequestedStatus] = React.useState<AttendanceStatus>("present")
  const [requestedCheckInAt, setRequestedCheckInAt] = React.useState("")
  const [requestedCheckOutAt, setRequestedCheckOutAt] = React.useState("")
  const [reasonId, setReasonId] = React.useState<string>(NO_REASON)
  const [note, setNote] = React.useState("")
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const { data: reasonOptions } = useQuery(attendanceReasonOptionsQueryOptions(companyId, "regularization"))

  const submitMutation = useMutation({
    mutationFn: (data: {
      date: string
      requestedStatus: AttendanceStatus
      requestedCheckInAt?: string
      requestedCheckOutAt?: string
      reasonId?: string
      note: string
    }) => submitRegularizationRequestAction(data, companyId),
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (note.trim().length < 1) {
      setFieldError("A note explaining the request is required")
      return
    }
    setFieldError(null)

    const result = await submitMutation.mutateAsync({
      date,
      requestedStatus,
      requestedCheckInAt: requestedCheckInAt ? new Date(requestedCheckInAt).toISOString() : undefined,
      requestedCheckOutAt: requestedCheckOutAt ? new Date(requestedCheckOutAt).toISOString() : undefined,
      reasonId: reasonId === NO_REASON ? undefined : reasonId,
      note: note.trim(),
    })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success("Regularization request submitted")
    await queryClient.invalidateQueries({ queryKey: attendanceRegularizationKeys.all })
    await queryClient.invalidateQueries({ queryKey: attendanceKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Request Regularization</DialogTitle>
          <DialogDescription>For {date} — sent to your reporting manager for approval.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label>Requested Status</Label>
            <Select
              value={requestedStatus}
              onValueChange={(value) => setRequestedStatus(value as AttendanceStatus)}
              items={STATUS_OPTIONS}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-3">
              <Label htmlFor="regularization-check-in">Check-in (optional)</Label>
              <Input
                id="regularization-check-in"
                type="datetime-local"
                value={requestedCheckInAt}
                onChange={(e) => setRequestedCheckInAt(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="regularization-check-out">Check-out (optional)</Label>
              <Input
                id="regularization-check-out"
                type="datetime-local"
                value={requestedCheckOutAt}
                onChange={(e) => setRequestedCheckOutAt(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <Label>Reason (optional)</Label>
            <Select
              value={reasonId}
              onValueChange={(value) => setReasonId(value ?? NO_REASON)}
              items={[
                { label: "None", value: NO_REASON },
                ...(reasonOptions ?? []).map((r) => ({ label: r.name, value: r.id })),
              ]}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_REASON}>None</SelectItem>
                {(reasonOptions ?? []).map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="regularization-note">Note</Label>
            <Textarea
              id="regularization-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Explain why this correction is needed"
              required
            />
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
