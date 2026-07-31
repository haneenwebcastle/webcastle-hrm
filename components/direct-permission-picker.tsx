"use client"

import * as React from "react"
import { ChevronRightIcon } from "lucide-react"

import type { GroupedPermissions } from "@/lib/api"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export type DirectEffect = "grant" | "deny"

// Passed to every row's <Select> below via its `items` prop. Base UI's
// Select can only resolve the trigger's displayed label from a SelectItem
// that's actually mounted (which doesn't happen until that specific
// dropdown has been opened at least once) — and these rows start
// pre-populated from an employee's *existing* direct permissions, not from
// empty/placeholder state, so without this every previously-set row would
// render the raw value ("inherit"/"grant"/"deny") instead of its label
// until someone opened it.
const EFFECT_SELECT_ITEMS = [
  { label: "Inherit from role", value: "inherit" },
  { label: "Grant", value: "grant" },
  { label: "Deny", value: "deny" },
]

/**
 * Per-permission grant/deny override picker for a single employee's
 * `directPermissions` — distinct from role-permission-picker.tsx's plain
 * on/off checkboxes because a direct permission has a third state
 * ("inherit from role", i.e. no entry at all) on top of grant/deny, and
 * because a direct "deny" can override a role that already grants it (see
 * the RBAC priority order in apis/src/core/rbac.ts).
 */
export function DirectPermissionPicker({
  groups,
  entries,
  onChange,
}: {
  groups: GroupedPermissions[]
  entries: Map<string, DirectEffect>
  onChange: (next: Map<string, DirectEffect>) => void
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

  const setEffect = (key: string, value: "inherit" | DirectEffect) => {
    const next = new Map(entries)
    if (value === "inherit") next.delete(key)
    else next.set(key, value)
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-2">
      {groups.map((group) => {
        const overrideCount = group.permissions.filter((p) => entries.has(p.key)).length
        const isOpen = openModules.has(group.module)

        return (
          <Collapsible
            key={group.module}
            open={isOpen}
            onOpenChange={() => toggleModuleOpen(group.module)}
            className="rounded-lg border"
          >
            <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
              <span className="font-medium">{group.moduleLabel}</span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                {overrideCount > 0 ? `${overrideCount} override(s)` : "No overrides"}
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
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <span className="text-sm">{permission.label}</span>
                    <Select
                      value={entries.get(permission.key) ?? "inherit"}
                      onValueChange={(value) =>
                        setEffect(permission.key, value as "inherit" | DirectEffect)
                      }
                      items={EFFECT_SELECT_ITEMS}
                    >
                      <SelectTrigger size="sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="inherit">Inherit from role</SelectItem>
                        <SelectItem value="grant">Grant</SelectItem>
                        <SelectItem value="deny">Deny</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ))}
                {group.permissions.length === 0 && (
                  <p className="px-3 py-2 text-xs text-muted-foreground">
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
