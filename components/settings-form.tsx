"use client"

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { ModuleSettingView } from "@/lib/api"
import {
  deleteSettingOverrideAction,
  testMailConnectionAction,
  writeSettingAction,
} from "@/app/dashboard/settings/actions"
import { moduleSettingsQueryOptions, settingKeys } from "@/lib/queries/settings"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { ChevronDownIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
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

/**
 * Renders every setting in one module from nothing but what the API
 * returns — no per-setting component, no switch statement keyed off a
 * setting's `key`. Adding a setting to apis/src/modules/settings/
 * setting-registry.ts (schema, default, uiControl) makes it show up here
 * automatically on the next load; this file never needs to change. That's
 * the whole point of the registry pattern (see that file's header comment).
 *
 * Company scope by default, with an optional department scope picker (task
 * #69) — the resolver has always supported department-level overrides (see
 * setting.resolver.ts), this is the UI entry point for it, now that the
 * Department module exists to pick a department from. Only settings whose
 * `scopes` includes `"department"` (see setting-registry.ts — currently the
 * attendance.* policies and employee.probation_period_days) can actually be
 * overridden per department; everything else stays read-only while a
 * department is selected, since there's nothing to write at that scope.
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
  const companyId = useActiveCompanyId(initialCompanyId)

  // `undefined` = viewing/editing at company scope (the historical default);
  // a real id = viewing "what would resolve for someone in this department"
  // and, for department-overridable settings, editing that department's row.
  const [selectedDepartmentId, setSelectedDepartmentId] = React.useState<string | undefined>(
    undefined
  )
  const { data: departmentOptions = [] } = useQuery(departmentOptionsQueryOptions(companyId))

  const { data, isPending, isFetching, isError, error } = useQuery(
    moduleSettingsQueryOptions({ module, companyId, departmentId: selectedDepartmentId })
  )
  const [dirty, setDirty] = React.useState<Record<string, unknown>>({})
  const [saving, setSaving] = React.useState(false)
  const [clearingKey, setClearingKey] = React.useState<string | null>(null)
  const [testingConnection, setTestingConnection] = React.useState(false)

  // Discard any unsaved edits when the switcher changes company, or the
  // scope picker changes department — they were staged against the previous
  // scope's rows and would otherwise get silently written to the new one on
  // the next Save. Done during render ("adjusting state when a prop
  // changes" — https://react.dev/learn/you-might-not-need-an-effect) rather
  // than in a useEffect, which would call setState synchronously in an
  // effect body and trigger an extra cascading render
  // (react-hooks/set-state-in-effect).
  const [prevCompanyId, setPrevCompanyId] = React.useState(companyId)
  const [prevDepartmentId, setPrevDepartmentId] = React.useState(selectedDepartmentId)
  if (companyId !== prevCompanyId || selectedDepartmentId !== prevDepartmentId) {
    setPrevCompanyId(companyId)
    setPrevDepartmentId(selectedDepartmentId)
    setDirty({})
  }

  const settings = data ?? []
  // Phase 5b: "advanced" settings (an unusual, opt-in policy most companies
  // will never touch — a late-coming deduction ratio, per-weekday grace
  // overrides, ...) are split out and rendered under a collapsed section,
  // off by default. A company that has no such policy never even sees
  // these fields exist; one that does can expand the section once and find
  // them grouped together with plain-language examples, not mixed in with
  // the everyday settings above.
  const basicSettings = settings.filter((s) => !s.advanced)
  const advancedSettings = settings.filter((s) => s.advanced)
  const [advancedExpanded, setAdvancedExpanded] = React.useState(false)

  const currentValue = (setting: ModuleSettingView): unknown =>
    Object.prototype.hasOwnProperty.call(dirty, setting.key) ? dirty[setting.key] : setting.value

  const setValue = (key: string, value: unknown) =>
    setDirty((prev) => ({ ...prev, [key]: value }))

  // A setting is editable in the current scope if either: we're at company
  // scope (always writable, same as before this feature existed), or a
  // department is selected AND this particular setting's `scopes` allows a
  // department-level override. Everything else is shown read-only rather
  // than hidden — seeing "this is fixed at company level" is more useful
  // than a field silently disappearing.
  const isEditableHere = (setting: ModuleSettingView): boolean =>
    !selectedDepartmentId || setting.scopes.includes("department")

  const handleSave = async () => {
    const keys = Object.keys(dirty)
    if (keys.length === 0) return
    setSaving(true)
    try {
      const results = await Promise.all(
        keys.map((key) => {
          const setting = settings.find((s) => s.key === key)
          const writeAtDepartment = selectedDepartmentId && setting?.scopes.includes("department")
          return writeSettingAction(key, {
            scope: writeAtDepartment ? "department" : "company",
            scopeId: writeAtDepartment ? selectedDepartmentId : undefined,
            value: dirty[key],
            companyId,
          })
        })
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

  // Deliberately tests the *saved* mail.* row, not `dirty` — there's no
  // draft-config test endpoint on the backend (see mail-transport.ts's
  // verifyMailConnection), and testing unsaved edits would risk confirming
  // credentials that were never actually persisted. If there are unsaved
  // changes, the toast below tells the person to save first.
  const handleTestConnection = async () => {
    if (Object.keys(dirty).length > 0) {
      toast.error("Save your changes first, then test the connection")
      return
    }
    setTestingConnection(true)
    try {
      const result = await testMailConnectionAction(companyId)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("SMTP connection verified")
    } finally {
      setTestingConnection(false)
    }
  }

  // "Clear override" only makes sense when *this* department (not some
  // ancestor further up the chain) is the one holding the row currently
  // winning — see setting.resolver.ts's nearest-ancestor-first walk.
  // resolvedScopeId is the id of the row that actually supplied the value,
  // which is only ever equal to selectedDepartmentId when the override
  // lives here, not inherited from a parent department.
  const handleClearOverride = async (setting: ModuleSettingView) => {
    if (!selectedDepartmentId) return
    setClearingKey(setting.key)
    try {
      const result = await deleteSettingOverrideAction(
        setting.key,
        "department",
        selectedDepartmentId,
        companyId
      )
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${setting.label} reverted to the next scope up`)
      await queryClient.invalidateQueries({ queryKey: settingKeys.all })
    } finally {
      setClearingKey(null)
    }
  }

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load settings: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label>Scope</Label>
        <Select
          value={selectedDepartmentId ?? "company"}
          onValueChange={(value) =>
            setSelectedDepartmentId(!value || value === "company" ? undefined : value)
          }
          items={[
            { label: "Company-wide", value: "company" },
            ...departmentOptions.map((o) => ({ label: o.path, value: o.id })),
          ]}
        >
          <SelectTrigger className="w-full max-w-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="company">Company-wide</SelectItem>
            {departmentOptions.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.path}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="max-w-2xl text-xs text-muted-foreground">
          {selectedDepartmentId
            ? "Showing what actually applies to this department. Only settings that allow a department override can be edited here — everything else stays fixed at company level."
            : "Showing the company-wide defaults. Pick a department above to view or override its settings."}
        </p>
      </div>

      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : settings.length === 0 ? (
        <p className="text-sm text-muted-foreground">No settings in this module yet.</p>
      ) : (
        <div className={`flex flex-col gap-6 transition-opacity ${isFetching ? "opacity-60" : ""}`}>
          {basicSettings.map((setting) => (
            <SettingRow
              key={setting.key}
              setting={setting}
              value={currentValue(setting)}
              onChange={(value) => setValue(setting.key, value)}
              editable={isEditableHere(setting)}
              hasOwnOverrideHere={
                selectedDepartmentId != null &&
                setting.resolvedAt === "department" &&
                setting.resolvedScopeId === selectedDepartmentId
              }
              selectedDepartmentId={selectedDepartmentId}
              canEdit={canEdit}
              clearingKey={clearingKey}
              onClearOverride={() => void handleClearOverride(setting)}
            />
          ))}

          {advancedSettings.length > 0 && (
            <div className="flex flex-col gap-2 border-t pt-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto w-fit justify-start gap-1.5 p-0 text-sm font-medium text-muted-foreground hover:text-foreground"
                onClick={() => setAdvancedExpanded((prev) => !prev)}
              >
                <ChevronDownIcon
                  className={`size-4 transition-transform ${advancedExpanded ? "rotate-180" : ""}`}
                />
                Advanced
              </Button>
              {!advancedExpanded && (
                <p className="text-xs text-muted-foreground">
                  Unusual policies most companies don&apos;t need — expand only if yours has one of these rules.
                </p>
              )}
              {advancedExpanded && (
                <div className="flex flex-col gap-6 pt-2">
                  {advancedSettings.map((setting) => (
                    <SettingRow
                      key={setting.key}
                      setting={setting}
                      value={currentValue(setting)}
                      onChange={(value) => setValue(setting.key, value)}
                      editable={isEditableHere(setting)}
                      hasOwnOverrideHere={
                        selectedDepartmentId != null &&
                        setting.resolvedAt === "department" &&
                        setting.resolvedScopeId === selectedDepartmentId
                      }
                      selectedDepartmentId={selectedDepartmentId}
                      canEdit={canEdit}
                      clearingKey={clearingKey}
                      onClearOverride={() => void handleClearOverride(setting)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {canEdit && (
            <div className="flex justify-end gap-2">
              {module === "mail_settings" && !selectedDepartmentId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleTestConnection()}
                  disabled={testingConnection}
                >
                  {testingConnection ? "Testing…" : "Test connection"}
                </Button>
              )}
              <Button onClick={() => void handleSave()} disabled={saving || Object.keys(dirty).length === 0}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** One setting's label/description/control/badges — extracted so the same row markup renders both the regular list and the Phase 5b "Advanced" collapsed section without duplicating this block. */
function SettingRow({
  setting,
  value,
  onChange,
  editable,
  hasOwnOverrideHere,
  selectedDepartmentId,
  canEdit,
  clearingKey,
  onClearOverride,
}: {
  setting: ModuleSettingView
  value: unknown
  onChange: (value: unknown) => void
  editable: boolean
  hasOwnOverrideHere: boolean
  selectedDepartmentId: string | undefined
  canEdit: boolean
  clearingKey: string | null
  onClearOverride: () => void
}) {
  return (
    <div className="flex flex-col gap-2 border-b pb-6 last:border-b-0 last:pb-0">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor={setting.key}>{setting.label}</Label>
          {setting.description && (
            <p className="max-w-2xl text-xs text-muted-foreground">{setting.description}</p>
          )}
          {setting.example && (
            <p className="max-w-2xl text-xs text-muted-foreground italic">{setting.example}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {selectedDepartmentId && !editable && (
            <Badge variant="outline" className="text-muted-foreground">
              Company-wide only
            </Badge>
          )}
          {selectedDepartmentId && editable && (
            <Badge variant={hasOwnOverrideHere ? "default" : "secondary"}>
              {hasOwnOverrideHere ? "Overridden here" : "Inherited"}
            </Badge>
          )}
          {setting.isLocked && <span className="text-xs text-muted-foreground">Locked</span>}
          {canEdit && hasOwnOverrideHere && (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto p-0 text-xs underline-offset-2 hover:underline"
              disabled={clearingKey === setting.key}
              onClick={onClearOverride}
            >
              {clearingKey === setting.key ? "Clearing…" : "Clear override"}
            </Button>
          )}
        </div>
      </div>
      <SettingControl
        id={setting.key}
        setting={setting}
        value={value}
        onChange={onChange}
        disabled={!canEdit || setting.isLocked || !editable}
      />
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
    default: {
      const stringValue = typeof value === "string" ? value : ""
      // Most `text` settings are a single short value (an SMTP host, a
      // from-name, ...) and fit an <Input> fine. A handful (e.g.
      // statutory.pt_slabs) store a JSON-encoded array/object as their
      // string value instead — there's no separate uiControl type for
      // "JSON text" (see SettingUiControl in lib/api.ts), so this widens
      // the existing "text" control generically for any value that looks
      // like JSON, rather than special-casing a specific setting key. A
      // multi-line box is just more usable for that shape of value; the
      // string itself round-trips untouched either way (no JSON.parse/
      // stringify here — onChange always hands back the raw textarea
      // string, same as the Input branch did).
      const looksLikeJson = /^\s*[[{]/.test(stringValue)
      if (looksLikeJson) {
        return (
          <Textarea
            id={id}
            className="max-w-xl font-mono text-xs"
            rows={6}
            value={stringValue}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        )
      }
      return (
        <Input
          id={id}
          className="max-w-xs"
          value={stringValue}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
      )
    }
  }
}
