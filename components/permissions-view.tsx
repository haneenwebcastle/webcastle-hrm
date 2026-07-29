"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { ChevronRightIcon, EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import type { Permission } from "@/lib/api"
import { deletePermissionAction } from "@/app/dashboard/permissions/actions"
import { permissionKeys, permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PermissionEditSheet } from "@/components/permission-edit-sheet"
import { PermissionFormSheet } from "@/components/permission-form-sheet"

/**
 * Read-only, grouped-by-module view of the permission catalog, with a way to
 * create/edit/delete the "custom" permissions on top of it (see
 * permission-form-sheet.tsx for why those are rare in practice). System
 * (auto-generated) permissions can only be viewed, per the backend's
 * isSystem protection in permission.service.ts.
 */
export function PermissionsView({
  canCreate,
  canEdit,
  canDelete,
}: {
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}) {
  const queryClient = useQueryClient()
  const { data: groups = [], isPending, isError, error } = useQuery(permissionsGroupedQueryOptions())
  const [openModules, setOpenModules] = React.useState<Set<string>>(new Set())
  const [creating, setCreating] = React.useState(false)
  const [editing, setEditing] = React.useState<Permission | null>(null)

  const deleteMutation = useMutation({ mutationFn: deletePermissionAction })

  const toggleModule = (key: string) => {
    setOpenModules((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleDelete = async (permission: Permission) => {
    if (!window.confirm(`Delete permission "${permission.label}" (${permission.key})?`)) return
    const result = await deleteMutation.mutateAsync(permission.id)
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success("Permission deleted")
    await queryClient.invalidateQueries({ queryKey: permissionKeys.all })
  }

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load permissions: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {canCreate && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" />
            Add Permission
          </Button>
        </div>
      )}

      {isPending && <p className="text-sm text-muted-foreground">Loading…</p>}

      <div className="flex flex-col gap-2">
        {groups.map((group) => {
          const isOpen = openModules.has(group.module)
          return (
            <Collapsible
              key={group.module}
              open={isOpen}
              onOpenChange={() => toggleModule(group.module)}
              className="rounded-lg border"
            >
              <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left">
                <span className="font-medium">{group.moduleLabel}</span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {group.permissions.length} permission(s)
                  <ChevronRightIcon
                    className={`size-4 transition-transform ${isOpen ? "rotate-90" : ""}`}
                  />
                </span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="flex flex-col divide-y border-t">
                  {group.permissions.map((permission) => (
                    <div
                      key={permission.key}
                      className="flex items-center justify-between gap-2 px-4 py-2"
                    >
                      <div className="flex flex-col">
                        <span className="flex items-center gap-2 text-sm">
                          {permission.label}
                          {permission.isSystem ? (
                            <Badge variant="outline">System</Badge>
                          ) : (
                            <Badge variant="secondary">Custom</Badge>
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {permission.key}
                          {permission.description ? ` — ${permission.description}` : ""}
                        </span>
                      </div>
                      {(canEdit || canDelete) && !permission.isSystem && (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground"
                              />
                            }
                          >
                            <EllipsisVerticalIcon />
                            <span className="sr-only">Open menu</span>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-36">
                            {canEdit && (
                              <DropdownMenuItem onClick={() => setEditing(permission)}>
                                Edit
                              </DropdownMenuItem>
                            )}
                            {canDelete && (
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => void handleDelete(permission)}
                              >
                                Delete
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  ))}
                  {group.permissions.length === 0 && (
                    <p className="px-4 py-3 text-sm text-muted-foreground">
                      No permissions defined for this module yet.
                    </p>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )
        })}
      </div>

      {creating && (
        <PermissionFormSheet
          onOpenChange={(open) => {
            if (!open) setCreating(false)
          }}
        />
      )}

      {editing && (
        <PermissionEditSheet
          permission={editing}
          onOpenChange={(open) => {
            if (!open) setEditing(null)
          }}
        />
      )}
    </div>
  )
}
