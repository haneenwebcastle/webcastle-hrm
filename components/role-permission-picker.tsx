"use client"

import * as React from "react"
import { ChevronRightIcon } from "lucide-react"

import type { GroupedPermissions } from "@/lib/api"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Label } from "@/components/ui/label"

/**
 * Grouped-by-module checkbox grid used to pick a role's `permissionKeys`.
 * Every module the platform knows about (module-registry.ts on the backend)
 * shows up here even if it has zero permissions selected — that's what makes
 * a brand-new HRM module "automatically" get a permission UI with no
 * frontend changes once its permissions are seeded.
 */
export function RolePermissionPicker({
  groups,
  selected,
  onChange,
  disabled = false,
}: {
  groups: GroupedPermissions[]
  selected: Set<string>
  onChange: (next: Set<string>) => void
  disabled?: boolean
}) {
  const [openModules, setOpenModules] = React.useState<Set<string>>(new Set())

  const toggleModuleOpen = (moduleKey: string) => {
    setOpenModules((prev) => {
      const next = new Set(prev)
      if (next.has(moduleKey)) next.delete(moduleKey)
      else next.add(moduleKey)
      return next
    })
  }

  const toggleKey = (key: string, checked: boolean) => {
    const next = new Set(selected)
    if (checked) next.add(key)
    else next.delete(key)
    onChange(next)
  }

  const toggleAllInModule = (group: GroupedPermissions, checked: boolean) => {
    const next = new Set(selected)
    for (const permission of group.permissions) {
      if (checked) next.add(permission.key)
      else next.delete(permission.key)
    }
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-2">
      {groups.map((group) => {
        const selectedInGroup = group.permissions.filter((p) => selected.has(p.key)).length
        const allSelected = group.permissions.length > 0 && selectedInGroup === group.permissions.length
        const someSelected = selectedInGroup > 0 && !allSelected
        const isOpen = openModules.has(group.module)

        return (
          <Collapsible
            key={group.module}
            open={isOpen}
            onOpenChange={() => toggleModuleOpen(group.module)}
            className="rounded-lg border"
          >
            <div className="flex items-center gap-2 px-3 py-2">
              <Checkbox
                id={`module-${group.module}`}
                checked={allSelected}
                indeterminate={someSelected}
                onCheckedChange={(checked) => toggleAllInModule(group, checked)}
                disabled={disabled || group.permissions.length === 0}
              />
              <CollapsibleTrigger className="flex flex-1 items-center justify-between gap-2 text-left">
                <Label htmlFor={`module-${group.module}`} className="font-medium">
                  {group.moduleLabel}
                </Label>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {selectedInGroup}/{group.permissions.length}
                  <ChevronRightIcon
                    className={`size-4 transition-transform ${isOpen ? "rotate-90" : ""}`}
                  />
                </span>
              </CollapsibleTrigger>
            </div>
            <CollapsibleContent>
              <div className="grid grid-cols-2 gap-2 border-t p-3 sm:grid-cols-3">
                {group.permissions.map((permission) => (
                  <Label
                    key={permission.key}
                    htmlFor={`perm-${permission.key}`}
                    className="flex items-center gap-2 text-sm font-normal"
                  >
                    <Checkbox
                      id={`perm-${permission.key}`}
                      checked={selected.has(permission.key)}
                      onCheckedChange={(checked) => toggleKey(permission.key, checked)}
                      disabled={disabled}
                    />
                    {permission.label}
                  </Label>
                ))}
                {group.permissions.length === 0 && (
                  <p className="col-span-full text-xs text-muted-foreground">
                    No permissions defined for this module yet.
                  </p>
                )}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )
      })}
    </div>
  )
}
