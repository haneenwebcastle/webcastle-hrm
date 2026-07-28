"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { GroupedPermissions, Role } from "@/lib/api"
import { createRoleAction, updateRoleAction } from "@/app/dashboard/roles/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RolePermissionPicker } from "@/components/role-permission-picker"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"

interface RoleFormSheetProps {
  mode: "create" | "edit"
  role?: Role
  groupedPermissions: GroupedPermissions[]
  onOpenChange: (open: boolean) => void
}

export function RoleFormSheet({ mode, role, groupedPermissions, onOpenChange }: RoleFormSheetProps) {
  const router = useRouter()
  const [name, setName] = React.useState(role?.name ?? "")
  const [description, setDescription] = React.useState(role?.description ?? "")
  const [selected, setSelected] = React.useState<Set<string>>(new Set(role?.permissionKeys ?? []))
  const [fieldError, setFieldError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  // The Super Admin role is permanently locked — no rename, no permission
  // edits, ever (see apis/src/modules/role/role.service.ts's updateRole).
  // The other 4 default roles are fully editable, so this only disables the
  // form for that one specific role, not for "isSystem" in general.
  const isLocked = mode === "edit" && role?.isSuperAdmin === true

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLocked) return

    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    setFieldError(null)

    setIsSubmitting(true)
    const result =
      mode === "create"
        ? await createRoleAction({
            name: name.trim(),
            description: description.trim() || undefined,
            permissionKeys: Array.from(selected),
          })
        : await updateRoleAction(role?.id ?? "", {
            name: name.trim(),
            description: description.trim() || undefined,
            permissionKeys: Array.from(selected),
          })
    setIsSubmitting(false)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? "Role created" : "Role updated")
    router.refresh()
    onOpenChange(false)
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{mode === "create" ? "Add Role" : `Edit ${role?.name}`}</SheetTitle>
          <SheetDescription>
            {isLocked
              ? "The Super Admin role is protected and can't be renamed, edited, or deleted."
              : "Pick which permissions this role grants across every module."}
          </SheetDescription>
        </SheetHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="role-name">Name</Label>
            <Input
              id="role-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isLocked}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="role-description">Description (optional)</Label>
            <Textarea
              id="role-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isLocked}
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Permissions</Label>
            <RolePermissionPicker
              groups={groupedPermissions}
              selected={selected}
              onChange={setSelected}
              disabled={isLocked}
            />
          </div>
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <SheetFooter>
          {!isLocked && (
            <Button onClick={(e) => void handleSubmit(e)} disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save"}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
