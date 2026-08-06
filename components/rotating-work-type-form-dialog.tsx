"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { ArrowDownIcon, ArrowUpIcon, XIcon } from "lucide-react"

import type { RotatingWorkType } from "@/lib/api"
import {
  createRotatingWorkTypeAction,
  updateRotatingWorkTypeAction,
} from "@/app/dashboard/rotating-work-types/actions"
import { rotatingWorkTypeKeys } from "@/lib/queries/rotating-work-types"
import { workTypeOptionsQueryOptions } from "@/lib/queries/work-types"
import { shiftScheduleKeys } from "@/lib/queries/shift-schedule"
import { Badge } from "@/components/ui/badge"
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

interface RotatingWorkTypeFormDialogProps {
  mode: "create" | "edit"
  rotatingWorkType?: RotatingWorkType
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function RotatingWorkTypeFormDialog({
  mode,
  rotatingWorkType,
  companyId,
  onOpenChange,
}: RotatingWorkTypeFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(rotatingWorkType?.name ?? "")
  const [description, setDescription] = React.useState(rotatingWorkType?.description ?? "")
  const [intervalDays, setIntervalDays] = React.useState(String(rotatingWorkType?.intervalDays ?? 7))
  const [isActive, setIsActive] = React.useState(rotatingWorkType?.isActive ?? true)
  const [workTypeIds, setWorkTypeIds] = React.useState<string[]>(rotatingWorkType?.workTypeIds ?? [])
  const [pendingAddId, setPendingAddId] = React.useState<string | undefined>(undefined)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const { data: workTypeOptions = [] } = useQuery(workTypeOptionsQueryOptions(companyId))
  const nameById = React.useMemo(() => new Map(workTypeOptions.map((w) => [w.id, w.name])), [workTypeOptions])
  const availableToAdd = workTypeOptions.filter((w) => !workTypeIds.includes(w.id))

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; workTypeIds: string[]; intervalDays: number }) =>
      createRotatingWorkTypeAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      description?: string
      workTypeIds?: string[]
      intervalDays?: number
      isActive?: boolean
    }) => updateRotatingWorkTypeAction(rotatingWorkType?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const addWorkType = () => {
    if (!pendingAddId) return
    setWorkTypeIds((prev) => [...prev, pendingAddId])
    setPendingAddId(undefined)
  }

  const removeWorkType = (id: string) => {
    setWorkTypeIds((prev) => prev.filter((existing) => existing !== id))
  }

  const moveWorkType = (index: number, direction: -1 | 1) => {
    setWorkTypeIds((prev) => {
      const next = [...prev]
      const targetIndex = index + direction
      if (targetIndex < 0 || targetIndex >= next.length) return prev
      ;[next[index], next[targetIndex]] = [next[targetIndex], next[index]]
      return next
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    if (workTypeIds.length < 2) {
      setFieldError("Add at least 2 work types to rotate through")
      return
    }
    const interval = Number(intervalDays)
    if (!Number.isInteger(interval) || interval < 1 || interval > 365) {
      setFieldError("Interval must be a whole number of days between 1 and 365")
      return
    }
    setFieldError(null)

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      workTypeIds,
      intervalDays: interval,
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
      mode === "create" ? `${result.rotatingWorkType.name} created` : `${result.rotatingWorkType.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: rotatingWorkTypeKeys.all })
    // See employee-shift-form-dialog.tsx's identical comment.
    await queryClient.invalidateQueries({ queryKey: shiftScheduleKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Add Rotating Work Type" : `Edit ${rotatingWorkType?.name}`}
          </DialogTitle>
          <DialogDescription>
            Cycles an employee through the listed work types in order, switching every interval.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="rotating-work-type-name">Name</Label>
            <Input
              id="rotating-work-type-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="rotating-work-type-description">Description (optional)</Label>
            <Textarea
              id="rotating-work-type-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="rotating-work-type-interval">Switch every (days)</Label>
            <Input
              id="rotating-work-type-interval"
              type="number"
              min={1}
              max={365}
              value={intervalDays}
              onChange={(e) => setIntervalDays(e.target.value)}
              className="max-w-32"
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Rotation order</Label>
            <p className="text-xs text-muted-foreground">
              Employees on this rotation move through these work types in order, then loop back to the
              start.
            </p>
            {workTypeIds.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {workTypeIds.map((id, index) => (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="w-6 justify-center">
                        {index + 1}
                      </Badge>
                      <span className="text-sm">{nameById.get(id) ?? id}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6 text-muted-foreground"
                        disabled={index === 0}
                        onClick={() => moveWorkType(index, -1)}
                      >
                        <ArrowUpIcon className="size-3.5" />
                        <span className="sr-only">Move up</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6 text-muted-foreground"
                        disabled={index === workTypeIds.length - 1}
                        onClick={() => moveWorkType(index, 1)}
                      >
                        <ArrowDownIcon className="size-3.5" />
                        <span className="sr-only">Move down</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6 text-muted-foreground"
                        onClick={() => removeWorkType(id)}
                      >
                        <XIcon className="size-3.5" />
                        <span className="sr-only">Remove</span>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-2">
              <Select
                value={pendingAddId}
                onValueChange={(value) => setPendingAddId(value ?? undefined)}
                items={availableToAdd.map((w) => ({ label: w.name, value: w.id }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a work type to add" />
                </SelectTrigger>
                <SelectContent>
                  {availableToAdd.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" variant="outline" size="sm" disabled={!pendingAddId} onClick={addWorkType}>
                Add
              </Button>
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
