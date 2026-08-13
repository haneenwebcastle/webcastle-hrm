"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { PERMISSION_ACTIONS } from "@/lib/constants"
import type { PermissionAction } from "@/lib/api"
import { createPermissionAction } from "@/app/dashboard/permissions/actions"
import { modulesQueryOptions, permissionKeys } from "@/lib/queries/permissions"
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
import { Textarea } from "@/components/ui/textarea"

const ACTION_LABELS: Record<PermissionAction, string> = {
  view: "View",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
  export: "Export",
  import: "Import",
  approve: "Approve",
  reject: "Reject",
  assign: "Assign",
  manage: "Manage",
  restore: "Restore",
  adjust: "Adjust",
}

/**
 * Creates a permission for a module × action pair the seed script hasn't
 * already generated. Every module in the registry gets all 11 standard
 * actions seeded automatically, so this is really only useful right after a
 * new module is added to module-registry.ts on the backend, before its
 * routes exist yet — the API will 409 for any combo that already exists.
 */
export function PermissionFormSheet({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient()
  const { data: modules = [] } = useQuery(modulesQueryOptions())
  const [module, setModule] = React.useState<string | null>(null)
  const [action, setAction] = React.useState<PermissionAction | null>(null)
  const [label, setLabel] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({ mutationFn: createPermissionAction })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!module) {
      setFieldError("Select a module")
      return
    }
    if (!action) {
      setFieldError("Select an action")
      return
    }
    if (!label.trim()) {
      setFieldError("Label is required")
      return
    }
    setFieldError(null)

    const result = await createMutation.mutateAsync({
      module,
      action,
      label: label.trim(),
      description: description.trim() || undefined,
    })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success("Permission created")
    await queryClient.invalidateQueries({ queryKey: permissionKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Permission</DialogTitle>
          <DialogDescription>
            For an ad-hoc action a module needs beyond the standard set. Most modules already
            have every standard action seeded, so this will usually be for a brand-new module.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          <div className="flex flex-col gap-3">
            <Label htmlFor="permission-module">Module</Label>
            <Select value={module ?? undefined} onValueChange={(value) => setModule(value)}>
              <SelectTrigger id="permission-module" className="w-full">
                <SelectValue placeholder="Select a module" />
              </SelectTrigger>
              <SelectContent>
                {modules.map((m) => (
                  <SelectItem key={m.key} value={m.key}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="permission-action">Action</Label>
            <Select
              value={action ?? undefined}
              onValueChange={(value) => setAction(value as PermissionAction)}
            >
              <SelectTrigger id="permission-action" className="w-full">
                <SelectValue placeholder="Select an action" />
              </SelectTrigger>
              <SelectContent>
                {PERMISSION_ACTIONS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {ACTION_LABELS[a]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="permission-label">Label</Label>
            <Input
              id="permission-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="permission-description">Description (optional)</Label>
            <Textarea
              id="permission-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={createMutation.isPending}>
            {createMutation.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
