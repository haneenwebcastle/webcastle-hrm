"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { JobRole } from "@/lib/api"
import { createJobRoleAction, updateJobRoleAction } from "@/app/dashboard/job-roles/actions"
import { jobRoleKeys } from "@/lib/queries/job-roles"
import { jobPositionOptionsQueryOptions } from "@/lib/queries/job-positions"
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

interface JobRoleFormDialogProps {
  mode: "create" | "edit"
  jobRole?: JobRole
  initialJobPositionId?: string | null
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function JobRoleFormDialog({
  mode,
  jobRole,
  initialJobPositionId,
  companyId,
  onOpenChange,
}: JobRoleFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(jobRole?.name ?? "")
  const [description, setDescription] = React.useState(jobRole?.description ?? "")
  const [jobPositionId, setJobPositionId] = React.useState<string | null>(
    mode === "edit" ? (jobRole?.jobPositionId ?? null) : (initialJobPositionId ?? null)
  )
  const [isActive, setIsActive] = React.useState(jobRole?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  // Job positions don't carry a precomputed "path" the way departments do —
  // join in the department path here so the picker still reads
  // "Department > Position" instead of a bare position name.
  const { data: departmentOptions = [] } = useQuery(departmentOptionsQueryOptions(companyId))
  const { data: jobPositions = [] } = useQuery(jobPositionOptionsQueryOptions(companyId))
  const departmentPathById = React.useMemo(
    () => new Map(departmentOptions.map((d) => [d.id, d.path])),
    [departmentOptions]
  )
  const positionItems = jobPositions.map((p) => ({
    label: `${departmentPathById.get(p.departmentId) ?? "—"} > ${p.name}`,
    value: p.id,
  }))

  const createMutation = useMutation({
    mutationFn: (data: { name: string; jobPositionId: string; description?: string }) =>
      createJobRoleAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      jobPositionId?: string
      description?: string
      isActive?: boolean
    }) => updateJobRoleAction(jobRole?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    if (!jobPositionId) {
      setFieldError("Select a job position")
      return
    }
    setFieldError(null)

    const payload = {
      name: name.trim(),
      jobPositionId,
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

    toast.success(mode === "create" ? `${result.jobRole.name} created` : `${result.jobRole.name} updated`)
    await queryClient.invalidateQueries({ queryKey: jobRoleKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Job Role" : `Edit ${jobRole?.name}`}</DialogTitle>
          <DialogDescription>A job role belongs to exactly one job position.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="job-role-name">Name</Label>
            <Input id="job-role-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Job position</Label>
            <Select
              value={jobPositionId ?? undefined}
              onValueChange={(value) => setJobPositionId(value)}
              items={positionItems}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a job position" />
              </SelectTrigger>
              <SelectContent>
                {positionItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="job-role-description">Description (optional)</Label>
            <Textarea
              id="job-role-description"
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
