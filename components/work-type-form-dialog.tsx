"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { WorkType } from "@/lib/api"
import { createWorkTypeAction, updateWorkTypeAction } from "@/app/dashboard/work-types/actions"
import { workTypeKeys } from "@/lib/queries/work-types"
import { shiftScheduleKeys } from "@/lib/queries/shift-schedule"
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

interface WorkTypeFormDialogProps {
  mode: "create" | "edit"
  workType?: WorkType
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function WorkTypeFormDialog({ mode, workType, companyId, onOpenChange }: WorkTypeFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(workType?.name ?? "")
  const [description, setDescription] = React.useState(workType?.description ?? "")
  const [isDefault, setIsDefault] = React.useState(workType?.isDefault ?? false)
  const [isActive, setIsActive] = React.useState(workType?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; isDefault?: boolean }) =>
      createWorkTypeAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      description?: string
      isDefault?: boolean
      isActive?: boolean
    }) => updateWorkTypeAction(workType?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    setFieldError(null)

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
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

    toast.success(mode === "create" ? `${result.workType.name} created` : `${result.workType.name} updated`)
    await queryClient.invalidateQueries({ queryKey: workTypeKeys.all })
    // See employee-shift-form-dialog.tsx's identical comment — this work
    // type's name feeds any employee's derived schedule display.
    await queryClient.invalidateQueries({ queryKey: shiftScheduleKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Work Type" : `Edit ${workType?.name}`}</DialogTitle>
          <DialogDescription>
            e.g. Work From Office, Work From Home, Hybrid, On-Duty.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="work-type-name">Name</Label>
            <Input id="work-type-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="work-type-description">Description (optional)</Label>
            <Textarea
              id="work-type-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="work-type-default"
              checked={isDefault}
              onCheckedChange={(checked) => setIsDefault(checked === true)}
            />
            <Label htmlFor="work-type-default" className="font-normal">
              Set as the default work type for this company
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
