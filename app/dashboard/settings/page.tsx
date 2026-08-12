import { redirect } from "next/navigation"

import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"
import { SettingsTabs, type SettingsModuleTab } from "./settings-tabs"

// One entry per Settings sub-module (see
// apis/src/modules/permission/module-registry.ts's *_settings entries and
// apis/src/modules/settings/setting-registry.ts's SettingModule union) —
// adding a 6th settings module means adding one line here plus its entry in
// both of those registries, not a new page/route.
const SETTINGS_MODULES = [
  { key: "general_settings", label: "General" },
  { key: "base_settings", label: "Base" },
  { key: "employee_settings", label: "Employee" },
  { key: "attendance_settings", label: "Attendance" },
  { key: "mail_settings", label: "Mail" },
  { key: "statutory_settings", label: "Statutory Deductions" },
] as const

export default async function SettingsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  // Visible per-module, same as every other permission-gated page in this
  // app — a role that only has attendance_settings.view sees just that one
  // tab, not all five. base_settings has no real "view" gate yet (nothing
  // to view — see settings-tabs.tsx's placeholder), so it's shown to anyone
  // who can see any settings module at all rather than gated on its own key.
  const visibleModules: SettingsModuleTab[] = SETTINGS_MODULES.filter(
    (m) => user.isSuperAdmin || user.permissions.includes(`${m.key}.view`) || m.key === "base_settings"
  ).map((m) => ({
    key: m.key,
    label: m.label,
    canEdit: user.isSuperAdmin || user.permissions.includes(`${m.key}.edit`),
  }))

  if (visibleModules.length === 0 || (visibleModules.length === 1 && visibleModules[0].key === "base_settings")) {
    redirect("/dashboard")
  }

  // A Super Admin has no company of their own — the API requires an
  // explicit companyId from them (see setting.service.ts's
  // resolveTargetCompanyId) and rejects the request with 400 otherwise,
  // which is exactly the "companyId is required for a Super Admin actor"
  // error this used to surface. Same cookie + initialCompanyId handoff as
  // /dashboard/employees and /dashboard/audit-log: a non-superadmin's own
  // company is applied server-side regardless of this value.
  const initialCompanyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !initialCompanyId) {
    return (
      <>
        <SiteHeader title="Settings" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and edit its settings.
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      <SiteHeader title="Settings" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <SettingsTabs modules={visibleModules} initialCompanyId={initialCompanyId} />
      </div>
    </>
  )
}
