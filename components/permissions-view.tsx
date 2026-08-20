"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  BarChart3Icon,
  Building2Icon,
  CalendarCheckIcon,
  ChevronRightIcon,
  EllipsisVerticalIcon,
  FileTextIcon,
  IdCardIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  MegaphoneIcon,
  NetworkIcon,
  PackageIcon,
  PartyPopperIcon,
  PlaneIcon,
  PlusIcon,
  SettingsIcon,
  ShieldIcon,
  TagIcon,
  TrendingUpIcon,
  UserPlusIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react"

import type { Permission } from "@/lib/api"
import { deletePermissionAction } from "@/app/dashboard/permissions/actions"
import { useConfirm } from "@/components/providers/confirm-provider"
import { permissionKeys, permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PermissionEditSheet } from "@/components/permission-edit-sheet"
import { PermissionFormSheet } from "@/components/permission-form-sheet"
import { SearchInput } from "@/components/search-input"

// Purely cosmetic — one icon per module so the catalog reads as a scannable
// grid instead of a wall of identical rows. Falls back to a generic icon for
// any module the registry adds later that isn't listed here yet.
const MODULE_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboardIcon,
  users: UsersIcon,
  employees: IdCardIcon,
  attendance: CalendarCheckIcon,
  leave: PlaneIcon,
  payroll: WalletIcon,
  departments: NetworkIcon,
  designations: TagIcon,
  roles: ShieldIcon,
  permissions: KeyRoundIcon,
  company: Building2Icon,
  reports: BarChart3Icon,
  settings: SettingsIcon,
  holidays: PartyPopperIcon,
  shifts: CalendarCheckIcon,
  assets: PackageIcon,
  recruitment: UserPlusIcon,
  performance: TrendingUpIcon,
  documents: FileTextIcon,
  announcements: MegaphoneIcon,
}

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
  const confirm = useConfirm()
  const { data: groups = [], isPending, isError, error } = useQuery(permissionsGroupedQueryOptions())
  // Stores just the key, not the whole group object — looking the live group
  // back up from `groups` every render means an edit/delete inside the modal
  // (which invalidates the permissions query) is reflected immediately
  // instead of the modal showing a stale snapshot from when it was opened.
  const [viewingModuleKey, setViewingModuleKey] = React.useState<string | null>(null)
  const [creating, setCreating] = React.useState(false)
  const [editing, setEditing] = React.useState<Permission | null>(null)
  const [search, setSearch] = React.useState("")

  const deleteMutation = useMutation({ mutationFn: deletePermissionAction })

  const filteredGroups = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return groups
    return groups.filter(
      (group) =>
        group.moduleLabel.toLowerCase().includes(q) ||
        group.permissions.some((p) => p.label.toLowerCase().includes(q) || p.key.includes(q))
    )
  }, [groups, search])

  const totalPermissions = React.useMemo(
    () => groups.reduce((sum, group) => sum + group.permissions.length, 0),
    [groups]
  )

  const viewingGroup = groups.find((g) => g.module === viewingModuleKey) ?? null
  const ViewingModuleIcon = viewingGroup ? (MODULE_ICONS[viewingGroup.module] ?? LayoutGridIcon) : null

  const handleDelete = async (permission: Permission) => {
    const confirmed = await confirm({
      title: `Delete permission "${permission.label}"?`,
      description: permission.key,
      confirmLabel: "Delete",
      variant: "destructive",
    })
    if (!confirmed) return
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
      <div className="flex flex-col-reverse items-start justify-between gap-3 sm:flex-row sm:items-center">
        <SearchInput
          mode="value"
          value={search}
          onChange={setSearch}
          placeholder="Search modules or permissions…"
          aria-label="Search permissions"
        />
        <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
          <p className="text-sm text-muted-foreground">
            {groups.length} module(s) · {totalPermissions} permission(s)
          </p>
          {canCreate && (
            <Button size="sm" onClick={() => setCreating(true)}>
              <PlusIcon data-icon="inline-start" />
              Add Permission
            </Button>
          )}
        </div>
      </div>

      {isPending && <p className="text-sm text-muted-foreground">Loading…</p>}

      {!isPending && filteredGroups.length === 0 && (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No modules match &ldquo;{search}&rdquo;.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {filteredGroups.map((group) => {
          const ModuleIcon = MODULE_ICONS[group.module] ?? LayoutGridIcon
          return (
            <button
              key={group.module}
              type="button"
              onClick={() => setViewingModuleKey(group.module)}
              className="flex w-full items-center gap-3 rounded-xl border bg-card/40 px-4 py-3 text-left transition-colors hover:bg-card hover:shadow-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <ModuleIcon className="size-4.5" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{group.moduleLabel}</span>
                <span className="text-xs text-muted-foreground">
                  {group.permissions.length} permission(s)
                </span>
              </div>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </button>
          )
        })}
      </div>

      {/* Each module's permission list opens in its own modal instead of
          expanding inline — with 20 modules in a multi-column grid, an
          inline accordion made one card balloon in height while its grid
          siblings stayed put, breaking the row alignment across columns. */}
      <Dialog
        open={viewingGroup !== null}
        onOpenChange={(open) => {
          if (!open) setViewingModuleKey(null)
        }}
      >
        {viewingGroup && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {ViewingModuleIcon && (
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <ViewingModuleIcon className="size-4" />
                  </div>
                )}
                {viewingGroup.moduleLabel}
              </DialogTitle>
              <DialogDescription>
                {viewingGroup.permissions.length} permission(s) in this module.
              </DialogDescription>
            </DialogHeader>
            {/* px-4 below sm to match DialogHeader's own p-4/sm:p-6 step: at
                375px the 48px this used to spend on horizontal padding was
                ~13% of the sheet, and permission keys are long unbroken
                dotted strings that need every pixel. */}
            <div className="scrollbar-thin flex flex-1 flex-col divide-y overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6">
              {viewingGroup.permissions.map((permission) => (
                <div
                  key={permission.key}
                  className="flex items-center justify-between gap-2 py-2.5 first:pt-0"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-1.5 text-sm">
                      {permission.label}
                      {permission.isSystem ? (
                        <Badge variant="outline">System</Badge>
                      ) : (
                        <Badge variant="secondary">Custom</Badge>
                      )}
                    </span>
                    {/* Wraps below sm, truncates from sm up. A single
                        truncated line is fine in a wide dialog, but in the
                        375px bottom sheet the ~290px left over once the
                        actions menu takes its column cut most keys off
                        mid-word and hid the description entirely — and the
                        key is the one thing a reader needs in full. */}
                    <span className="font-mono text-xs break-words text-muted-foreground sm:truncate">
                      {permission.key}
                      {permission.description ? ` — ${permission.description}` : ""}
                    </span>
                  </div>
                  {(canEdit || canDelete) && !permission.isSystem && (
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" />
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
              {viewingGroup.permissions.length === 0 && (
                <p className="py-3 text-sm text-muted-foreground">
                  No permissions defined for this module yet.
                </p>
              )}
            </div>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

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
