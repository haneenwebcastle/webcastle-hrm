"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { DisciplinaryActionSeverity, DisciplinaryActionType } from "@/lib/api"
import {
  createDisciplinaryActionTypeAction,
  updateDisciplinaryActionTypeAction,
} from "@/app/dashboard/disciplinary-action-types/actions"
import { disciplinaryActionTypeKeys } from "@/lib/queries/disciplinary-action-types"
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

const SEVERITY_ITEMS: { label: string; value: DisciplinaryActionSeverity }[] = [
  { label: "Low", value: "low" },
  { label: "Medium", value: "medium" },
  { label: "High", value: "high" },
  { label: "Critical", value: "critical" },
]

interface DisciplinaryActionTypeFormDialogProps {
  mode: "create" | "edit"
  disciplinaryActionType?: DisciplinaryActionType
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function DisciplinaryActionTypeFormDialog({
  mode,
  disciplinaryActionType,
  companyId,
  onOpenChange,
}: DisciplinaryActionTypeFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(disciplinaryActionType?.name ?? "")
  const [description, setDescription] = React.useState(disciplinaryActionType?.description ?? "")
  const [severity, setSeverity] = React.useState<DisciplinaryActionSeverity>(
    disciplinaryActionType?.severity ?? "low"
  )
  const [requiresApproval, setRequiresApproval] = React.useState(
    disciplinaryActionType?.requiresApproval ?? false
  )
  const [isActive, setIsActive] = React.useState(disciplinaryActionType?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: {
      name: string
      description?: string
      severity: DisciplinaryActionSeverity
      requiresApproval?: boolean
    }) => createDisciplinaryActionTypeAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      description?: string
      severity?: DisciplinaryActionSeverity
      requiresApproval?: boolean
      isActive?: boolean
    }) => updateDisciplinaryActionTypeAction(disciplinaryActionType?.id ?? "", data),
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
      severity,
      requiresApproval,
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
        ? `${result.disciplinaryActionType.name} created`
        : `${result.disciplinaryActionType.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: disciplinaryActionTypeKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Add Disciplinary Action Type" : `Edit ${disciplinaryActionType?.name}`}
          </DialogTitle>
          <DialogDescription>e.g. Verbal Warning, Written Warning, Suspension, Termination.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="disciplinary-action-type-name">Name</Label>
            <Input
              id="disciplinary-action-type-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="disciplinary-action-type-description">Description (optional)</Label>
            <Textarea
              id="disciplinary-action-type-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Severity</Label>
            <Select
              value={severity}
              onValueChange={(value) => setSeverity(value as DisciplinaryActionSeverity)}
              items={SEVERITY_ITEMS}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SEVERITY_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="disciplinary-action-type-requires-approval"
              checked={requiresApproval}
              onCheckedChange={(checked) => setRequiresApproval(checked === true)}
            />
            <Label htmlFor="disciplinary-action-type-requires-approval" className="font-normal">
              Issuing this action requires approval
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
