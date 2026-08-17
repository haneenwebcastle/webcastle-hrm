"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Role, RoleDataScope } from "@/lib/api"
import { createRoleAction, updateRoleAction } from "@/app/dashboard/roles/actions"
import { roleKeys } from "@/lib/queries/roles"
import { permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RolePermissionPicker } from "@/components/role-permission-picker"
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

const DATA_SCOPE_OPTIONS: { label: string; description: string; value: RoleDataScope }[] = [
  { label: "Self only", description: "Only their own records", value: "self" },
  { label: "Team", description: "Themself + everyone reporting to them, any depth", value: "team" },
  { label: "Department", description: "Everyone in their own department", value: "department" },
  {
    label: "Department + sub-departments",
    description: "Their department and every department nested under it",
    value: "department_tree",
  },
  { label: "Whole company", description: "No restriction (the default)", value: "company" },
]

interface RoleFormSheetProps {
  mode: "create" | "edit"
  role?: Role
  // Which company a new role belongs to — only read for mode: "create" (see
  // createMutation below). Editing an existing role never needs this: the
  // role's own companyId already determines its scope server-side.
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function RoleFormSheet({ mode, role, companyId, onOpenChange }: RoleFormSheetProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(role?.name ?? "")
  const [description, setDescription] = React.useState(role?.description ?? "")
  const [selected, setSelected] = React.useState<Set<string>>(new Set(role?.permissionKeys ?? []))
  const [isDefaultForNewMemberships, setIsDefaultForNewMemberships] = React.useState(
    role?.isDefaultForNewMemberships ?? false
  )
  const [dataScope, setDataScope] = React.useState<RoleDataScope>(role?.dataScope ?? "company")
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  // Owns its own query for the permission catalog rather than receiving it
  // as a prop threaded down from the page — this sheet (and the Users
  // feature's direct-permissions picker) are the only consumers, and this
  // way it's cached/shared automatically instead of needing a parent to
  // fetch it on every consumer's behalf.
  const { data: groupedPermissions = [] } = useQuery(permissionsGroupedQueryOptions())

  const createMutation = useMutation({
    mutationFn: (data: {
      name: string
      description?: string
      permissionKeys: string[]
      isDefaultForNewMemberships?: boolean
      dataScope?: RoleDataScope
    }) => createRoleAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name: string
      description?: string
      permissionKeys: string[]
      isDefaultForNewMemberships?: boolean
      dataScope?: RoleDataScope
    }) => updateRoleAction(role?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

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

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      permissionKeys: Array.from(selected),
      isDefaultForNewMemberships,
      dataScope,
    }
    const result =
      mode === "create"
        ? await createMutation.mutateAsync(payload)
        : await updateMutation.mutateAsync(payload)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? "Role created" : "Role updated")
    await queryClient.invalidateQueries({ queryKey: roleKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Role" : `Edit ${role?.name}`}</DialogTitle>
          <DialogDescription>
            {isLocked
              ? "The Super Admin role is protected and can't be renamed, edited, or deleted."
              : "Pick which permissions this role grants across every module."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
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
            <Label>Data scope</Label>
            <Select
              value={dataScope}
              onValueChange={(value) => setDataScope(value as RoleDataScope)}
              items={DATA_SCOPE_OPTIONS}
              disabled={isLocked}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATA_SCOPE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {DATA_SCOPE_OPTIONS.find((o) => o.value === dataScope)?.description} — how far this
              role&apos;s holder can see into other employees&apos; records on scoped list/report endpoints.
            </p>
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
          <div className="flex items-center gap-2">
            <Checkbox
              id="role-default-for-new-memberships"
              checked={isDefaultForNewMemberships}
              onCheckedChange={(checked) => setIsDefaultForNewMemberships(checked === true)}
              disabled={isLocked}
            />
            <Label htmlFor="role-default-for-new-memberships" className="font-normal">
              Default role for new employees — used when nobody explicitly picks a role
              (self-registration, Google sign-in, or an invite left on &quot;No role&quot;)
            </Label>
          </div>
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            {isLocked ? "Close" : "Cancel"}
          </DialogClose>
          {!isLocked && (
            <Button onClick={(e) => void handleSubmit(e)} disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
