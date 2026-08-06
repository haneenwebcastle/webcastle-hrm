"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { AttendanceReason, AttendanceReasonTrigger } from "@/lib/api"
import {
  createAttendanceReasonAction,
  updateAttendanceReasonAction,
} from "@/app/dashboard/attendance-reasons/actions"
import { attendanceReasonKeys } from "@/lib/queries/attendance-reasons"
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

const TRIGGER_OPTIONS: { label: string; value: AttendanceReasonTrigger }[] = [
  { label: "Late", value: "late" },
  { label: "Early Out", value: "early_out" },
  { label: "Work From Home", value: "work_from_home" },
  { label: "On Duty", value: "on_duty" },
  { label: "Regularization", value: "regularization" },
]

interface AttendanceReasonFormDialogProps {
  mode: "create" | "edit"
  attendanceReason?: AttendanceReason
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function AttendanceReasonFormDialog({
  mode,
  attendanceReason,
  companyId,
  onOpenChange,
}: AttendanceReasonFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(attendanceReason?.name ?? "")
  const [description, setDescription] = React.useState(attendanceReason?.description ?? "")
  const [appliesTo, setAppliesTo] = React.useState<AttendanceReasonTrigger[]>(attendanceReason?.appliesTo ?? [])
  const [isActive, setIsActive] = React.useState(attendanceReason?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; appliesTo?: AttendanceReasonTrigger[] }) =>
      createAttendanceReasonAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      description?: string | null
      appliesTo?: AttendanceReasonTrigger[]
      isActive?: boolean
    }) => updateAttendanceReasonAction(attendanceReason?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const toggleTrigger = (trigger: AttendanceReasonTrigger) => {
    setAppliesTo((prev) =>
      prev.includes(trigger) ? prev.filter((t) => t !== trigger) : [...prev, trigger]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 1) {
      setFieldError("Name is required")
      return
    }
    setFieldError(null)

    const payload = { name: name.trim(), description: description.trim() || undefined, appliesTo }
    const result =
      mode === "create"
        ? await createMutation.mutateAsync(payload)
        : await updateMutation.mutateAsync({ ...payload, isActive })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(
      mode === "create" ? `${result.attendanceReason.name} created` : `${result.attendanceReason.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: attendanceReasonKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Reason" : `Edit ${attendanceReason?.name}`}</DialogTitle>
          <DialogDescription>e.g. Traffic, Medical Appointment, Client Visit.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="attendance-reason-name">Name</Label>
            <Input
              id="attendance-reason-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="attendance-reason-description">Description</Label>
            <Textarea
              id="attendance-reason-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional"
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Applies to</Label>
            <div className="flex flex-wrap gap-2">
              {TRIGGER_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggleTrigger(option.value)}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                    appliesTo.includes(option.value)
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input text-muted-foreground"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Leave all unselected to make this reason available for every trigger.
            </p>
          </div>
          {mode === "edit" && (
            <div className="flex flex-col gap-3">
              <Label>Status</Label>
              <Select
                value={isActive ? "active" : "inactive"}
                onValueChange={(value) => setIsActive(value === "active")}
                items={[
                  { label: "Active", value: "active" },
                  { label: "Inactive", value: "inactive" },
                ]}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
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
