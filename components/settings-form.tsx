"use client"

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { ModuleSettingView } from "@/lib/api"
import { writeSettingAction } from "@/app/dashboard/settings/actions"
import { moduleSettingsQueryOptions, settingKeys } from "@/lib/queries/settings"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/**
 * Renders every setting in one module from nothing but what the API
 * returns — no per-setting component, no switch statement keyed off a
 * setting's `key`. Adding a setting to apis/src/modules/settings/
 * setting-registry.ts (schema, default, uiControl) makes it show up here
 * automatically on the next load; this file never needs to change. That's
 * the whole point of the registry pattern (see that file's header comment).
 *
 * Company-scope only for now — this only ever writes at `scope: "company"`.
 * Department/employee-level overrides (the resolver already supports them —
 * see setting.resolver.ts) get their own UI entry point once the
 * Department module (Track A, not built yet) exists to pick a department
 * from.
 */
export function SettingsForm({
  module,
  canEdit,
  initialCompanyId,
}: {
  module: string
  canEdit: boolean
  // Super Admin only — see settings/page.tsx / settings-tabs.tsx. Undefined
  // for every other actor, whose own company the API resolves regardless of
  // what (if anything) is passed here.
  initialCompanyId?: string
}) {
  const queryClient = useQueryClient()
  // Same "server value until hydrated, then live store" split as
  // components/employees-table.tsx — before the encrypted-localStorage read
  // resolves, `selectedCompanyId` isn't trustworthy, so fall back to the
  // cookie-derived prop. After hydration, this also makes the switcher
  // change the company reactively (new companyId -> new queryKey -> refetch).
  const hasHydrated = useCompanyContextStore((state) => state.hasHydrated)
  const storeCompanyId = useCompanyContextStore((state) => state.selectedCompanyId)
  const companyId = hasHydrated ? (storeCompanyId ?? undefined) : initialCompanyId

  const { data, isPending, isFetching, isError, error } = useQuery(
    moduleSettingsQueryOptions({ module, companyId })
  )
  const [dirty, setDirty] = React.useState<Record<string, unknown>>({})
  const [saving, setSaving] = React.useState(false)

  // Discard any unsaved edits when the switcher changes company — they were
  // staged against the previous company's rows and would otherwise get
  // silently written to the new one on the next Save. Done during render
  // ("adjusting state when a prop changes" —
  // https://react.dev/learn/you-might-not-need-an-effect) rather than in a
  // useEffect, which would call setState synchronously in an effect body and
  // trigger an extra cascading render (react-hooks/set-state-in-effect).
  const [prevCompanyId, setPrevCompanyId] = React.useState(companyId)
  if (companyId !== prevCompanyId) {
    setPrevCompanyId(companyId)
    setDirty({})
  }

  const settings = data ?? []

  const currentValue = (setting: ModuleSettingView): unknown =>
    Object.prototype.hasOwnProperty.call(dirty, setting.key) ? dirty[setting.key] : setting.value

  const setValue = (key: string, value: unknown) =>
    setDirty((prev) => ({ ...prev, [key]: value }))

  const handleSave = async () => {
    const keys = Object.keys(dirty)
    if (keys.length === 0) return
    setSaving(true)
    try {
      const results = await Promise.all(
        keys.map((key) =>
          writeSettingAction(key, { scope: "company", value: dirty[key], companyId })
        )
      )
      const failed = results.find((r): r is { error: string } => "error" in r)
      if (failed) {
        toast.error(failed.error)
        return
      }
      toast.success("Settings saved")
      setDirty({})
      await queryClient.invalidateQueries({ queryKey: settingKeys.all })
    } finally {
      setSaving(false)
    }
  }

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load settings: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  if (isPending) {
    return <p className="text-sm text-muted-foreground">Loading…</p>
  }

  if (settings.length === 0) {
    return <p className="text-sm text-muted-foreground">No settings in this module yet.</p>
  }

  return (
    <div className={`flex flex-col gap-6 transition-opacity ${isFetching ? "opacity-60" : ""}`}>
      {settings.map((setting) => (
        <div
          key={setting.key}
          className="flex flex-col gap-2 border-b pb-6 last:border-b-0 last:pb-0"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor={setting.key}>{setting.label}</Label>
              {setting.description && (
                <p className="max-w-2xl text-xs text-muted-foreground">{setting.description}</p>
              )}
            </div>
            {setting.isLocked && (
              <span className="shrink-0 text-xs text-muted-foreground">Locked</span>
            )}
          </div>
          <SettingControl
            id={setting.key}
            setting={setting}
            value={currentValue(setting)}
            onChange={(value) => setValue(setting.key, value)}
            disabled={!canEdit || setting.isLocked}
          />
        </div>
      ))}
      {canEdit && (
        <div className="flex justify-end">
          <Button onClick={() => void handleSave()} disabled={saving || Object.keys(dirty).length === 0}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      )}
    </div>
  )
}

function SettingControl({
  id,
  setting,
  value,
  onChange,
  disabled,
}: {
  id: string
  setting: ModuleSettingView
  value: unknown
  onChange: (value: unknown) => void
  disabled: boolean
}) {
  const control = setting.uiControl

  switch (control.type) {
    case "toggle":
      return (
        <Checkbox
          id={id}
          checked={Boolean(value)}
          onCheckedChange={(checked) => onChange(checked === true)}
          disabled={disabled}
        />
      )

    case "select":
      return (
        <Select
          value={typeof value === "string" ? value : ""}
          onValueChange={(next) => {
            if (next !== null) onChange(next)
          }}
          disabled={disabled}
        >
          <SelectTrigger id={id} className="w-full max-w-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {control.options.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )

    case "number":
      return (
        <Input
          id={id}
          type="number"
          className="max-w-xs"
          min={control.min}
          max={control.max}
          step={control.step ?? 1}
          value={typeof value === "number" ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
          disabled={disabled}
        />
      )

    case "password": {
      // Never fed the real value back in — the API redacts `isSecret`
      // fields to `{ isSet: boolean }` (see setting.service.ts's redact()),
      // so there's no real value to show anyway. Uncontrolled on purpose:
      // typing here only ever means "set a new password," never "edit the
      // existing one." Leaving it untouched means `dirty` never gets this
      // key, so Save doesn't overwrite the stored credential with "".
      const isSet =
        typeof value === "object" &&
        value !== null &&
        "isSet" in value &&
        (value as { isSet: boolean }).isSet
      return (
        <Input
          id={id}
          type="password"
          className="max-w-xs"
          placeholder={isSet ? "Set — leave blank to keep" : "Not set"}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
      )
    }

    case "text":
    default:
      return (
        <Input
          id={id}
          className="max-w-xs"
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
      )
  }
}
