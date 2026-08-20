"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { EmployeeShift } from "@/lib/api"
import { createEmployeeShiftAction, updateEmployeeShiftAction } from "@/app/dashboard/employee-shifts/actions"
import { employeeShiftKeys } from "@/lib/queries/employee-shifts"
import { shiftScheduleKeys } from "@/lib/queries/shift-schedule"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { cn } from "@/lib/utils"

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

interface EmployeeShiftFormDialogProps {
  mode: "create" | "edit"
  employeeShift?: EmployeeShift
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function EmployeeShiftFormDialog({
  mode,
  employeeShift,
  companyId,
  onOpenChange,
}: EmployeeShiftFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(employeeShift?.name ?? "")
  const [description, setDescription] = React.useState(employeeShift?.description ?? "")
  const [startTime, setStartTime] = React.useState(employeeShift?.startTime ?? "09:00")
  const [endTime, setEndTime] = React.useState(employeeShift?.endTime ?? "18:00")
  const [breakMinutes, setBreakMinutes] = React.useState(String(employeeShift?.breakMinutes ?? 60))
  const [weeklyOffDays, setWeeklyOffDays] = React.useState<number[]>(employeeShift?.weeklyOffDays ?? [0])
  const [graceInMinutes, setGraceInMinutes] = React.useState(String(employeeShift?.graceInMinutes ?? 0))
  const [graceOutMinutes, setGraceOutMinutes] = React.useState(String(employeeShift?.graceOutMinutes ?? 0))
  const [isDefault, setIsDefault] = React.useState(employeeShift?.isDefault ?? false)
  const [isActive, setIsActive] = React.useState(employeeShift?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const isNightShiftPreview = endTime !== "" && startTime !== "" && endTime <= startTime

  const createMutation = useMutation({
    mutationFn: (data: {
      name: string
      description?: string
      startTime: string
      endTime: string
      breakMinutes?: number
      weeklyOffDays?: number[]
      graceInMinutes?: number
      graceOutMinutes?: number
      isDefault?: boolean
    }) => createEmployeeShiftAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      description?: string
      startTime?: string
      endTime?: string
      breakMinutes?: number
      weeklyOffDays?: number[]
      graceInMinutes?: number
      graceOutMinutes?: number
      isDefault?: boolean
      isActive?: boolean
    }) => updateEmployeeShiftAction(employeeShift?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const toggleWeeklyOffDay = (day: number) => {
    setWeeklyOffDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    if (startTime === endTime) {
      setFieldError("Start time and end time can't be the same")
      return
    }
    setFieldError(null)

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      startTime,
      endTime,
      breakMinutes: Number(breakMinutes) || 0,
      weeklyOffDays,
      graceInMinutes: Number(graceInMinutes) || 0,
      graceOutMinutes: Number(graceOutMinutes) || 0,
      isDefault,
    }
    const result =
      mode === "create"
        ? await createMutation.mutateAsync(payload)
        : await updateMutation.mutateAsync({ ...payload, isActive })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(
      mode === "create" ? `${result.employeeShift.name} created` : `${result.employeeShift.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: employeeShiftKeys.all })
    // This shift's startTime/endTime/weeklyOffDays feed directly into any
    // employee's derived schedule (schedule.service.ts) — without this, an
    // already-open Shift & Schedule sheet keeps showing the pre-edit values
    // until its 30s staleTime lapses and something happens to trigger a
    // refetch.
    await queryClient.invalidateQueries({ queryKey: shiftScheduleKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Shift" : `Edit ${employeeShift?.name}`}</DialogTitle>
          <DialogDescription>e.g. Day Shift 9-6, Night Shift 10pm-6am.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="employee-shift-name">Name</Label>
            <Input id="employee-shift-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="employee-shift-description">Description (optional)</Label>
            <Textarea
              id="employee-shift-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-3">
              <Label htmlFor="employee-shift-start">Start time</Label>
              <Input
                id="employee-shift-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="employee-shift-end">End time</Label>
              <Input
                id="employee-shift-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>
          {isNightShiftPreview && (
            <Badge variant="secondary" className="w-fit">
              Crosses midnight (night shift)
            </Badge>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col gap-3">
              <Label htmlFor="employee-shift-break">Break (min)</Label>
              <Input
                id="employee-shift-break"
                type="number"
                min={0}
                max={720}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="employee-shift-grace-in">Grace in (min)</Label>
              <Input
                id="employee-shift-grace-in"
                type="number"
                min={0}
                max={180}
                value={graceInMinutes}
                onChange={(e) => setGraceInMinutes(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="employee-shift-grace-out">Grace out (min)</Label>
              <Input
                id="employee-shift-grace-out"
                type="number"
                min={0}
                max={180}
                value={graceOutMinutes}
                onChange={(e) => setGraceOutMinutes(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <Label>Weekly off days</Label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_LABELS.map((label, day) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => toggleWeeklyOffDay(day)}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                    weeklyOffDays.includes(day)
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-transparent text-muted-foreground hover:bg-muted"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="employee-shift-default"
              checked={isDefault}
              onCheckedChange={(checked) => setIsDefault(checked === true)}
            />
            <Label htmlFor="employee-shift-default" className="font-normal">
              Set as the default shift for this company
            </Label>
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
