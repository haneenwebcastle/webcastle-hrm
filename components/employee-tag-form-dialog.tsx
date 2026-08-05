"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { CheckIcon } from "lucide-react"

import type { EmployeeTag } from "@/lib/api"
import { createEmployeeTagAction, updateEmployeeTagAction } from "@/app/dashboard/employee-tags/actions"
import { employeeTagKeys } from "@/lib/queries/employee-tags"
import { Badge } from "@/components/ui/badge"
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

// A fixed, curated palette rather than an open color picker — keeps every
// tenant's tag colors visually consistent and legible (all chosen for
// readable white text) instead of accumulating arbitrary, possibly
// low-contrast hex values over time.
const PRESET_COLORS = [
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#84cc16",
  "#22c55e",
  "#14b8a6",
  "#06b6d4",
  "#3b82f6",
  "#6366f1",
  "#a855f7",
  "#d946ef",
  "#ec4899",
  "#64748b",
]

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/

interface EmployeeTagFormDialogProps {
  mode: "create" | "edit"
  employeeTag?: EmployeeTag
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function EmployeeTagFormDialog({ mode, employeeTag, companyId, onOpenChange }: EmployeeTagFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(employeeTag?.name ?? "")
  const [color, setColor] = React.useState(employeeTag?.color ?? PRESET_COLORS[0])
  const [isActive, setIsActive] = React.useState(employeeTag?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: { name: string; color: string }) => createEmployeeTagAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: { name?: string; color?: string; isActive?: boolean }) =>
      updateEmployeeTagAction(employeeTag?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 1) {
      setFieldError("Name is required")
      return
    }
    if (!HEX_COLOR_REGEX.test(color)) {
      setFieldError("Pick a valid color")
      return
    }
    setFieldError(null)

    const payload = { name: name.trim(), color }
    const result =
      mode === "create"
        ? await createMutation.mutateAsync(payload)
        : await updateMutation.mutateAsync({ ...payload, isActive })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? `${result.employeeTag.name} created` : `${result.employeeTag.name} updated`)
    await queryClient.invalidateQueries({ queryKey: employeeTagKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Tag" : `Edit ${employeeTag?.name}`}</DialogTitle>
          <DialogDescription>e.g. Remote, Flight Risk, Top Performer.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="employee-tag-name">Name</Label>
            <Input id="employee-tag-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Color</Label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  className="flex size-7 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition-shadow"
                  style={{ backgroundColor: swatch, boxShadow: color === swatch ? `0 0 0 2px ${swatch}` : undefined }}
                  onClick={() => setColor(swatch)}
                  aria-label={`Use color ${swatch}`}
                >
                  {color === swatch && <CheckIcon className="size-4 text-white" />}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Preview:</span>
            <Badge style={{ backgroundColor: color, color: "#fff" }}>{name.trim() || "Tag name"}</Badge>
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
