"use client"

import * as React from "react"
import { ChevronRightIcon } from "lucide-react"

import type { GroupedPermissions } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Label } from "@/components/ui/label"

const OTHER_SECTION = "Other (not yet on a page)"
const SECTION_ORDER = [
  "Platform",
  "Organization",
  "Employee Configuration",
  "Attendance",
  "Leave",
  "Communication",
  "Payroll",
  "Management",
  "System",
  OTHER_SECTION,
]

interface PageDef {
  section: string
  label: string
  // Exact permission keys this page's UI actually checks, in display order.
  // A key may legitimately appear under more than one page (e.g.
  // "leave.view" under both "My Leave" and "Leave Calendar") when two
  // sidebar items are genuinely gated by the exact same permission — ticking
  // it from either page grants the same underlying key, since `selected` is
  // one shared Set either way.
  keys: string[]
  note?: string
}

/**
 * One entry per real sidebar page (admin/components/app-sidebar.tsx),
 * titled with that EXACT label, listing the EXACT permission keys that
 * page's frontend/backend code actually checks — cross-referenced against
 * every requirePermission/.includes() call in the codebase, not guessed
 * from module names. This is deliberately more granular than
 * module-registry.ts's module grouping: several modules bundle actions that
 * really belong to a different page than their own catalog screen (e.g.
 * shifts.assign/salary_structures.assign/work_types.assign are all
 * exercised from the Employees profile page's assignment sheets, not from
 * the Shifts/Salary Structures/Work Types catalog pages themselves;
 * documents.* has no catalog page of its own at all — it's the
 * upload-a-document sheet embedded in Employees). A page with exactly one
 * key renders as a single plain checkbox; more than one keeps the
 * expandable multi-checkbox card.
 */
const PAGE_DEFS: PageDef[] = [
  { section: "Platform", label: "Dashboard", keys: ["dashboard.view"] },
  { section: "Platform", label: "Approvals", keys: [], note: "No permission required — every employee sees their own approvals." },

  { section: "Organization", label: "Companies", keys: ["company.view", "company.edit"] },
  {
    section: "Organization",
    label: "Employees",
    // Includes every profile-sheet action reachable from an employee's
    // detail page — document uploads, and the "assign" actions for shifts/
    // salary structure/work type, which live here (not on their own catalog
    // pages) per the codebase's own convention comment in
    // app/dashboard/employees/page.tsx.
    keys: [
      "employees.view",
      "employees.create",
      "employees.edit",
      "employees.delete",
      "employees.export",
      "employees.import",
      "employees.assign",
      "documents.view",
      "documents.create",
      "documents.delete",
      "documents.export",
      "shifts.assign",
      "salary_structures.assign",
      "work_types.assign",
    ],
  },
  { section: "Organization", label: "Org Chart", keys: ["employees.view"], note: "Shared with Employees" },
  { section: "Organization", label: "Departments", keys: ["departments.view", "departments.create", "departments.edit", "departments.delete"] },
  { section: "Organization", label: "Job Positions", keys: ["designations.view", "designations.create", "designations.edit", "designations.delete"] },
  { section: "Organization", label: "Job Roles", keys: ["job_roles.view", "job_roles.create", "job_roles.edit", "job_roles.delete"] },
  { section: "Organization", label: "Employee Groups", keys: ["employee_groups.view", "employee_groups.create", "employee_groups.edit", "employee_groups.delete"] },

  { section: "Employee Configuration", label: "Work Types", keys: ["work_types.view", "work_types.create", "work_types.edit", "work_types.delete"] },
  { section: "Employee Configuration", label: "Rotating Work Types", keys: ["rotating_work_types.view", "rotating_work_types.create", "rotating_work_types.edit", "rotating_work_types.delete"] },
  { section: "Employee Configuration", label: "Employee Types", keys: ["employee_types.view", "employee_types.create", "employee_types.edit", "employee_types.delete"] },
  { section: "Employee Configuration", label: "Disciplinary Action Types", keys: ["disciplinary_action_types.view", "disciplinary_action_types.create", "disciplinary_action_types.edit", "disciplinary_action_types.delete"] },
  { section: "Employee Configuration", label: "Employee Tags", keys: ["employee_tags.view", "employee_tags.create", "employee_tags.edit", "employee_tags.delete"] },

  { section: "Attendance", label: "Attendance", keys: ["attendance.view", "attendance.export"], note: "Self-service check-in and own history — export covers the report download." },
  { section: "Attendance", label: "Employee Attendance", keys: ["attendance.view_all", "attendance.edit"], note: "Cross-employee lookup + manual override" },
  { section: "Attendance", label: "Attendance Reasons", keys: ["attendance_reasons.view", "attendance_reasons.create", "attendance_reasons.edit", "attendance_reasons.delete"] },
  { section: "Attendance", label: "Shifts", keys: ["shifts.view", "shifts.create", "shifts.edit", "shifts.delete"] },
  { section: "Attendance", label: "Rotating Shifts", keys: ["shifts.view", "shifts.create", "shifts.edit", "shifts.delete"], note: "Shares the Shifts permission keys" },

  { section: "Leave", label: "My Leave", keys: ["leave.view", "leave.create"] },
  { section: "Leave", label: "My Holidays", keys: ["leave.view"], note: "Shared with My Leave" },
  { section: "Leave", label: "Leave Types", keys: ["leave_types.view", "leave_types.create", "leave_types.edit", "leave_types.delete"] },
  {
    section: "Leave",
    label: "Holiday Calendars",
    // Includes the dated-entry CRUD from the nested [id]/holidays page too —
    // that page has no sidebar entry of its own, it's reached FROM this one.
    keys: [
      "holiday_calendars.view",
      "holiday_calendars.create",
      "holiday_calendars.edit",
      "holiday_calendars.delete",
      "holidays.create",
      "holidays.edit",
      "holidays.delete",
    ],
  },
  { section: "Leave", label: "Leave Balances", keys: ["leave.adjust"] },
  { section: "Leave", label: "Leave Restrictions", keys: ["leave_restrictions.view", "leave_restrictions.manage"] },
  { section: "Leave", label: "Leave Calendar", keys: ["leave.view"], note: "Shared with My Leave" },
  { section: "Leave", label: "Leave Reports", keys: ["leave.export"] },

  { section: "Communication", label: "Email Templates", keys: ["email_templates.view", "email_templates.edit", "email_templates.manage"] },
  { section: "Communication", label: "Email Send Log", keys: ["email_log.view"] },
  { section: "Communication", label: "Internal Mail", keys: ["internal_mail.create"] },
  { section: "Communication", label: "Employee of the Month", keys: ["employee_of_month.view", "employee_of_month.create"] },

  { section: "Payroll", label: "Salary Components", keys: ["salary_components.view", "salary_components.create", "salary_components.edit", "salary_components.delete"] },
  { section: "Payroll", label: "Salary Structures", keys: ["salary_structures.view", "salary_structures.create", "salary_structures.edit", "salary_structures.delete"] },
  { section: "Payroll", label: "Payroll Runs", keys: ["payroll.view", "payroll.create", "payroll.approve", "payroll.reject", "payroll.export"] },
  { section: "Payroll", label: "Payroll History", keys: ["payroll.view"], note: "Shared with Payroll Runs" },
  { section: "Payroll", label: "Statutory Settings", keys: ["statutory_settings.view", "statutory_settings.edit"] },

  { section: "Management", label: "Roles", keys: ["roles.view", "roles.create", "roles.edit", "roles.delete"] },
  { section: "Management", label: "Permissions", keys: ["permissions.view", "permissions.create", "permissions.edit", "permissions.delete"] },

  {
    section: "System",
    label: "Settings",
    // One page, five tabbed sub-modules — kept as a single card since
    // that's genuinely how it's laid out for the person configuring it.
    keys: [
      "general_settings.view",
      "general_settings.edit",
      "employee_settings.view",
      "employee_settings.edit",
      "attendance_settings.view",
      "attendance_settings.edit",
      "mail_settings.view",
      "mail_settings.edit",
      "mail_settings.manage",
    ],
  },
  { section: "System", label: "Audit Log", keys: ["audit_log.view"] },
  { section: "System", label: "Background Jobs", keys: ["jobs.view"] },
]

/**
 * Grouped-by-page checkbox picker used to select a role's `permissionKeys`.
 * Titled and ordered to exactly match app-sidebar.tsx — see PAGE_DEFS above,
 * which was built by cross-referencing every requirePermission/.includes()
 * call in the codebase to the actual page it gates, not by guessing from
 * module names. Any permission key the backend defines (module-registry.ts)
 * that isn't claimed by a real page yet — because the feature genuinely
 * isn't built (e.g. Recruitment, Performance) or the key is a defined-but-
 * unused registry leftover (e.g. attendance.approve/reject, roles.assign) —
 * still shows up in the trailing "Other" section, grouped by its backend
 * module, so nothing is ever silently hidden or unreachable from this UI.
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
  const [openKeys, setOpenKeys] = React.useState<Set<string>>(new Set())

  const toggleOpen = (id: string) => {
    setOpenKeys((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleKey = (key: string, checked: boolean) => {
    const next = new Set(selected)
    if (checked) next.add(key)
    else next.delete(key)
    onChange(next)
  }

  const toggleKeys = (keys: string[], checked: boolean) => {
    const next = new Set(selected)
    for (const key of keys) {
      if (checked) next.add(key)
      else next.delete(key)
    }
    onChange(next)
  }

  // Flat lookup of every real permission the backend returned, keyed by its
  // key — PAGE_DEFS only lists key strings, this is where labels actually
  // come from (so a label edit in module-registry.ts is still the single
  // source of truth for wording).
  const permissionByKey = React.useMemo(() => {
    const map = new Map<string, GroupedPermissions["permissions"][number]>()
    for (const group of groups) {
      for (const permission of group.permissions) {
        map.set(permission.key, permission)
      }
    }
    return map
  }, [groups])

  const claimedKeys = React.useMemo(() => new Set(PAGE_DEFS.flatMap((p) => p.keys)), [])

  const otherGroups = React.useMemo(
    () =>
      groups
        .map((group) => ({ ...group, permissions: group.permissions.filter((p) => !claimedKeys.has(p.key)) }))
        .filter((group) => group.permissions.length > 0),
    [groups, claimedKeys]
  )

  const sectioned = React.useMemo(() => {
    const bySection = new Map<string, { label: string; note?: string; keys: string[] }[]>()
    for (const def of PAGE_DEFS) {
      const existing = bySection.get(def.section)
      const entry = { label: def.label, note: def.note, keys: def.keys }
      if (existing) existing.push(entry)
      else bySection.set(def.section, [entry])
    }
    const result = SECTION_ORDER.filter((s) => s !== OTHER_SECTION).map((section) => ({
      section,
      pages: bySection.get(section) ?? [],
    }))
    return result.filter((s) => s.pages.length > 0)
  }, [])

  const allSelectableKeys = groups.flatMap((g) => g.permissions.map((p) => p.key))
  const totalPermissions = allSelectableKeys.length
  const totalSelected = allSelectableKeys.filter((k) => selected.has(k)).length

  const renderPageCard = (page: { label: string; note?: string; keys: string[] }) => {
    const permissions = page.keys.map((k) => permissionByKey.get(k)).filter((p): p is NonNullable<typeof p> => !!p)
    const id = `page-${page.label}`

    if (permissions.length === 0) {
      // No permission at all (e.g. Approvals) — informational only, matches
      // "if a sidebar item has no CRUD, just show a normal note/check" for
      // the zero-permission case too, instead of silently omitting the page.
      return (
        <div key={page.label} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 opacity-70">
          <span className="text-sm font-medium">{page.label}</span>
          <span className="text-[11px] text-muted-foreground">{page.note ?? "No permission required"}</span>
        </div>
      )
    }

    if (permissions.length === 1) {
      const permission = permissions[0]
      return (
        <Label
          key={page.label}
          htmlFor={`perm-${permission.key}`}
          className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm font-normal"
        >
          <span className="flex flex-col">
            <span className="font-medium">{page.label}</span>
            {page.note && <span className="text-[11px] text-muted-foreground">{page.note}</span>}
          </span>
          <Checkbox
            id={`perm-${permission.key}`}
            checked={selected.has(permission.key)}
            onCheckedChange={(checked) => toggleKey(permission.key, checked)}
            disabled={disabled}
          />
        </Label>
      )
    }

    const selectedCount = permissions.filter((p) => selected.has(p.key)).length
    const allSelected = selectedCount === permissions.length
    const someSelected = selectedCount > 0 && !allSelected
    const isOpen = openKeys.has(id)

    return (
      <Collapsible key={page.label} open={isOpen} onOpenChange={() => toggleOpen(id)} className="rounded-lg border">
        <div className="flex items-center gap-2 px-3 py-2">
          <Checkbox
            id={`module-${id}`}
            checked={allSelected}
            indeterminate={someSelected}
            onCheckedChange={(checked) => toggleKeys(permissions.map((p) => p.key), checked)}
            disabled={disabled}
          />
          <CollapsibleTrigger className="flex flex-1 items-center justify-between gap-2 text-left">
            <div className="flex flex-col">
              <Label htmlFor={`module-${id}`} className="font-medium">
                {page.label}
              </Label>
              {page.note && <span className="text-[11px] text-muted-foreground">{page.note}</span>}
            </div>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {selectedCount}/{permissions.length}
              <ChevronRightIcon className={`size-4 transition-transform ${isOpen ? "rotate-90" : ""}`} />
            </span>
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <div className="grid grid-cols-1 gap-2 border-t p-3 sm:grid-cols-2 md:grid-cols-3">
            {permissions.map((permission) => (
              <Label key={permission.key} htmlFor={`perm-${permission.key}`} className="flex items-center gap-2 text-sm font-normal whitespace-nowrap">
                <Checkbox
                  id={`perm-${permission.key}`}
                  checked={selected.has(permission.key)}
                  onCheckedChange={(checked) => toggleKey(permission.key, checked)}
                  disabled={disabled}
                />
                {permission.label}
              </Label>
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2">
        <span className="text-xs text-muted-foreground">
          {totalSelected}/{totalPermissions} permissions granted
        </span>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="xs" onClick={() => toggleKeys(allSelectableKeys, true)} disabled={disabled}>
            Select all
          </Button>
          <Button type="button" variant="outline" size="xs" onClick={() => toggleKeys(allSelectableKeys, false)} disabled={disabled}>
            Clear all
          </Button>
        </div>
      </div>

      {sectioned.map(({ section, pages }) => {
        const sectionKeys = pages.flatMap((p) => p.keys).filter((k) => permissionByKey.has(k))
        const sectionSelected = sectionKeys.filter((k) => selected.has(k)).length
        return (
          <div key={section} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{section}</h4>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {sectionSelected}/{sectionKeys.length}
                </span>
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:pointer-events-none disabled:opacity-50"
                  onClick={() => toggleKeys(sectionKeys, true)}
                  disabled={disabled}
                >
                  All
                </button>
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:pointer-events-none disabled:opacity-50"
                  onClick={() => toggleKeys(sectionKeys, false)}
                  disabled={disabled}
                >
                  None
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-2">{pages.map(renderPageCard)}</div>
          </div>
        )
      })}

      {otherGroups.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{OTHER_SECTION}</h4>
          <p className="text-[11px] text-muted-foreground">
            Permissions not yet wired to any page — either the feature isn&apos;t built yet, or the key is a defined-but-unused
            registry leftover. Kept here so nothing is hidden.
          </p>
          <div className="flex flex-col gap-2">
            {otherGroups.map((group) => {
              const isOpen = openKeys.has(`other-${group.module}`)
              const selectedCount = group.permissions.filter((p) => selected.has(p.key)).length
              const allSelected = selectedCount === group.permissions.length
              const someSelected = selectedCount > 0 && !allSelected
              return (
                <Collapsible
                  key={group.module}
                  open={isOpen}
                  onOpenChange={() => toggleOpen(`other-${group.module}`)}
                  className="rounded-lg border"
                >
                  <div className="flex items-center gap-2 px-3 py-2">
                    <Checkbox
                      id={`other-module-${group.module}`}
                      checked={allSelected}
                      indeterminate={someSelected}
                      onCheckedChange={(checked) => toggleKeys(group.permissions.map((p) => p.key), checked)}
                      disabled={disabled}
                    />
                    <CollapsibleTrigger className="flex flex-1 items-center justify-between gap-2 text-left">
                      <Label htmlFor={`other-module-${group.module}`} className="font-medium">
                        {group.moduleLabel}
                      </Label>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {selectedCount}/{group.permissions.length}
                        <ChevronRightIcon className={`size-4 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                      </span>
                    </CollapsibleTrigger>
                  </div>
                  <CollapsibleContent>
                    <div className="grid grid-cols-1 gap-2 border-t p-3 sm:grid-cols-2 md:grid-cols-3">
                      {group.permissions.map((permission) => (
                        <Label key={permission.key} htmlFor={`perm-${permission.key}`} className="flex items-center gap-2 text-sm font-normal whitespace-nowrap">
                          <Checkbox
                            id={`perm-${permission.key}`}
                            checked={selected.has(permission.key)}
                            onCheckedChange={(checked) => toggleKey(permission.key, checked)}
                            disabled={disabled}
                          />
                          {permission.label}
                        </Label>
                      ))}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
