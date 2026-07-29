"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Permission } from "@/lib/api"
import { updatePermissionAction } from "@/app/dashboard/permissions/actions"
import { permissionKeys } from "@/lib/queries/permissions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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

export function PermissionEditSheet({
  permission,
  onOpenChange,
}: {
  permission: Permission
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [label, setLabel] = React.useState(permission.label)
  const [description, setDescription] = React.useState(permission.description ?? "")

  const updateMutation = useMutation({
    mutationFn: (data: { label?: string; description?: string }) =>
      updatePermissionAction(permission.id, data),
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!label.trim()) {
      toast.error("Label is required")
      return
    }

    const result = await updateMutation.mutateAsync({
      label: label.trim(),
      description: description.trim() || undefined,
    })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success("Permission updated")
    await queryClient.invalidateQueries({ queryKey: permissionKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Permission</DialogTitle>
          <DialogDescription>{permission.key}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          <div className="flex flex-col gap-3">
            <Label htmlFor="permission-edit-label">Label</Label>
            <Input id="permission-edit-label" value={label} onChange={(e) => setLabel(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="permission-edit-description">Description (optional)</Label>
            <Textarea
              id="permission-edit-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={updateMutation.isPending}>
            {updateMutation.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
