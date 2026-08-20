"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { BlackoutPeriod, BlackoutPeriodFormData, DepartmentOption } from "@/lib/api"
import {
  createBlackoutPeriodAction,
  updateBlackoutPeriodAction,
} from "@/app/dashboard/leave-restrictions/actions"
import { blackoutPeriodKeys } from "@/lib/queries/blackout-periods"
import { Button } from "@/components/ui/button"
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

interface LeaveTypeOption {
  id: string
  name: string
  code?: string
}

interface BlackoutPeriodFormDialogProps {
  mode: "create" | "edit"
  blackoutPeriod?: BlackoutPeriod
  companyId?: string
  departmentOptions: DepartmentOption[]
  leaveTypeOptions: LeaveTypeOption[]
  onOpenChange: (open: boolean) => void
}

const ALL = "__all__"

export function BlackoutPeriodFormDialog({
  mode,
  blackoutPeriod,
  companyId,
  departmentOptions,
  leaveTypeOptions,
  onOpenChange,
}: BlackoutPeriodFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(blackoutPeriod?.name ?? "")
  const [startDate, setStartDate] = React.useState(blackoutPeriod?.startDate.slice(0, 10) ?? "")
  const [endDate, setEndDate] = React.useState(blackoutPeriod?.endDate.slice(0, 10) ?? "")
  const [departmentId, setDepartmentId] = React.useState(blackoutPeriod?.departmentId ?? ALL)
  const [leaveTypeId, setLeaveTypeId] = React.useState(blackoutPeriod?.leaveTypeId ?? ALL)
  const [isActive, setIsActive] = React.useState(blackoutPeriod?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: BlackoutPeriodFormData) => createBlackoutPeriodAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: Partial<BlackoutPeriodFormData> & { isActive?: boolean }) =>
      updateBlackoutPeriodAction(blackoutPeriod?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    if (!startDate || !endDate) {
      setFieldError("Start and end date are required")
      return
    }
    if (endDate < startDate) {
      setFieldError("End date can't be before start date")
      return
    }
    setFieldError(null)

    const payload: BlackoutPeriodFormData = {
      name: name.trim(),
      startDate,
      endDate,
      departmentId: departmentId === ALL ? null : departmentId,
      leaveTypeId: leaveTypeId === ALL ? null : leaveTypeId,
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
      mode === "create"
        ? `${result.blackoutPeriod.name} created`
        : `${result.blackoutPeriod.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: blackoutPeriodKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Blackout Period" : `Edit ${blackoutPeriod?.name}`}</DialogTitle>
          <DialogDescription>e.g. Year-end close, Product launch week.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="blackout-name">Name</Label>
            <Input id="blackout-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Label htmlFor="blackout-start">Start date</Label>
              <Input
                id="blackout-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="blackout-end">End date</Label>
              <Input
                id="blackout-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Label>Department</Label>
              <Select
                value={departmentId}
                // Base UI's onValueChange hands back `string | null` (null when
                // the selection is cleared), so the setter can't be passed
                // directly. ALL is this field's own "no narrowing" sentinel —
                // "Whole company" — which is exactly what a cleared selection
                // means here. Same guard style as employees-table.tsx's filters.
                onValueChange={(value) => setDepartmentId(value ?? ALL)}
                items={[{ label: "Whole company", value: ALL }, ...departmentOptions.map((d) => ({ label: d.name, value: d.id }))]}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Whole company</SelectItem>
                  {departmentOptions.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-3">
              <Label>Leave type</Label>
              <Select
                value={leaveTypeId}
                onValueChange={(value) => setLeaveTypeId(value ?? ALL)}
                items={[{ label: "All leave types", value: ALL }, ...leaveTypeOptions.map((lt) => ({ label: lt.name, value: lt.id }))]}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All leave types</SelectItem>
                  {leaveTypeOptions.map((lt) => (
                    <SelectItem key={lt.id} value={lt.id}>
                      {lt.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
