"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { JobPosition } from "@/lib/api"
import { createJobPositionAction, updateJobPositionAction } from "@/app/dashboard/job-positions/actions"
import { jobPositionKeys } from "@/lib/queries/job-positions"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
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

interface JobPositionFormDialogProps {
  mode: "create" | "edit"
  jobPosition?: JobPosition
  // Pre-selected department when creating from a department-filtered view —
  // ignored in edit mode (the position's own current departmentId is shown).
  initialDepartmentId?: string | null
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function JobPositionFormDialog({
  mode,
  jobPosition,
  initialDepartmentId,
  companyId,
  onOpenChange,
}: JobPositionFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(jobPosition?.name ?? "")
  const [description, setDescription] = React.useState(jobPosition?.description ?? "")
  const [departmentId, setDepartmentId] = React.useState<string | null>(
    mode === "edit" ? (jobPosition?.departmentId ?? null) : (initialDepartmentId ?? null)
  )
  const [isActive, setIsActive] = React.useState(jobPosition?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const { data: departmentOptions = [] } = useQuery(departmentOptionsQueryOptions(companyId))

  const createMutation = useMutation({
    mutationFn: (data: { name: string; departmentId: string; description?: string }) =>
      createJobPositionAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      departmentId?: string
      description?: string
      isActive?: boolean
    }) => updateJobPositionAction(jobPosition?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    if (!departmentId) {
      setFieldError("Select a department")
      return
    }
    setFieldError(null)

    const payload = {
      name: name.trim(),
      departmentId,
      description: description.trim() || undefined,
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
      mode === "create" ? `${result.jobPosition.name} created` : `${result.jobPosition.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: jobPositionKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Job Position" : `Edit ${jobPosition?.name}`}</DialogTitle>
          <DialogDescription>
            A job position (designation) belongs to exactly one department.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="job-position-name">Name</Label>
            <Input id="job-position-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Department</Label>
            <Select
              value={departmentId ?? undefined}
              onValueChange={(value) => setDepartmentId(value)}
              items={departmentOptions.map((o) => ({ label: o.path, value: o.id }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a department" />
              </SelectTrigger>
              <SelectContent>
                {departmentOptions.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="job-position-description">Description (optional)</Label>
            <Textarea
              id="job-position-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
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
