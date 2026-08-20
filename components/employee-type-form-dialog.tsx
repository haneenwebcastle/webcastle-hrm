"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { EmployeeType } from "@/lib/api"
import { createEmployeeTypeAction, updateEmployeeTypeAction } from "@/app/dashboard/employee-types/actions"
import { employeeTypeKeys } from "@/lib/queries/employee-types"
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

interface EmployeeTypeFormDialogProps {
  mode: "create" | "edit"
  employeeType?: EmployeeType
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function EmployeeTypeFormDialog({
  mode,
  employeeType,
  companyId,
  onOpenChange,
}: EmployeeTypeFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(employeeType?.name ?? "")
  const [description, setDescription] = React.useState(employeeType?.description ?? "")
  const [probationDurationDays, setProbationDurationDays] = React.useState(
    employeeType?.probationDurationDays !== undefined ? String(employeeType.probationDurationDays) : ""
  )
  const [noticePeriodDays, setNoticePeriodDays] = React.useState(
    employeeType?.noticePeriodDays !== undefined ? String(employeeType.noticePeriodDays) : ""
  )
  const [isDefault, setIsDefault] = React.useState(employeeType?.isDefault ?? false)
  const [isActive, setIsActive] = React.useState(employeeType?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: {
      name: string
      description?: string
      probationDurationDays?: number
      noticePeriodDays?: number
      isDefault?: boolean
    }) => createEmployeeTypeAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      description?: string
      probationDurationDays?: number | null
      noticePeriodDays?: number | null
      isDefault?: boolean
      isActive?: boolean
    }) => updateEmployeeTypeAction(employeeType?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const parseOptionalDays = (value: string, label: string): number | undefined | null => {
    if (value.trim() === "") return mode === "edit" ? null : undefined
    const parsed = Number(value)
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 3650) {
      throw new Error(`${label} must be a whole number of days between 0 and 3650`)
    }
    return parsed
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }

    let probation: number | undefined | null
    let notice: number | undefined | null
    try {
      probation = parseOptionalDays(probationDurationDays, "Probation duration")
      notice = parseOptionalDays(noticePeriodDays, "Notice period")
    } catch (err) {
      setFieldError(err instanceof Error ? err.message : "Invalid input")
      return
    }
    setFieldError(null)

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      probationDurationDays: probation ?? undefined,
      noticePeriodDays: notice ?? undefined,
      isDefault,
    }
    const result =
      mode === "create"
        ? await createMutation.mutateAsync(payload)
        : await updateMutation.mutateAsync({
            ...payload,
            probationDurationDays: probation,
            noticePeriodDays: notice,
            isActive,
          })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(
      mode === "create" ? `${result.employeeType.name} created` : `${result.employeeType.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: employeeTypeKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Employee Type" : `Edit ${employeeType?.name}`}</DialogTitle>
          <DialogDescription>e.g. Permanent, Probation, Intern, Contract.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="employee-type-name">Name</Label>
            <Input
              id="employee-type-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="employee-type-description">Description (optional)</Label>
            <Textarea
              id="employee-type-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-3">
              <Label htmlFor="employee-type-probation">Probation duration (days)</Label>
              <Input
                id="employee-type-probation"
                type="number"
                min={0}
                max={3650}
                placeholder="Optional"
                value={probationDurationDays}
                onChange={(e) => setProbationDurationDays(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="employee-type-notice">Notice period (days)</Label>
              <Input
                id="employee-type-notice"
                type="number"
                min={0}
                max={3650}
                placeholder="Optional"
                value={noticePeriodDays}
                onChange={(e) => setNoticePeriodDays(e.target.value)}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="employee-type-default"
              checked={isDefault}
              onCheckedChange={(checked) => setIsDefault(checked === true)}
            />
            <Label htmlFor="employee-type-default" className="font-normal">
              Set as the default employee type for this company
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
