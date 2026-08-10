"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { CompanySwitcher, type CompanySwitcherOption } from "@/components/company-switcher"
import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import { usePermission } from "@/lib/permissions"
import {
  AwardIcon,
  Building2Icon,
  BriefcaseIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  BanIcon,
  CheckCheckIcon,
  ClipboardListIcon,
  ClockIcon,
  GitBranchIcon,
  HistoryIcon,
  IdCardIcon,
  KeyRoundIcon,
  LaptopIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  MailIcon,
  MailPlusIcon,
  NetworkIcon,
  PlaneIcon,
  RepeatIcon,
  ScaleIcon,
  SendIcon,
  SettingsIcon,
  ShieldIcon,
  UsersIcon,
  UsersRoundIcon,
} from "lucide-react"

// Companies is permission-gated like every other item here (company.view) —
// not a hardcoded isSuperAdmin check. A Super Admin sees every company on
// /dashboard/companies (has() always returns true for them — see
// lib/permissions.tsx); anyone else with company.view sees the same page,
// scoped server-side to just their own company (see
// apis/src/modules/company/company.service.ts's listCompanies).
//
// Settings uses `anyPermission` (not `permission`) because its page shows
// one tab per settings sub-module (general/base/employee/attendance/mail —
// see app/dashboard/settings/page.tsx) — a role with only, say,
// attendance_settings.view should still see the nav link, even though it
// doesn't hold every one of those keys.
const ADMIN_NAV_ITEMS = [
  { href: "/dashboard/companies", label: "Companies", icon: Building2Icon, permission: "company.view" },
  { href: "/dashboard/employees", label: "Employees", icon: UsersIcon, permission: "employees.view" },
  { href: "/dashboard/departments", label: "Departments", icon: NetworkIcon, permission: "departments.view" },
  // Permission key stays "designations" — see apis's module-registry.ts
  // comment on why this module (Job Position in the roadmap's naming)
  // wasn't given a fresh key.
  { href: "/dashboard/job-positions", label: "Job Positions", icon: IdCardIcon, permission: "designations.view" },
  { href: "/dashboard/job-roles", label: "Job Roles", icon: BriefcaseIcon, permission: "job_roles.view" },
  {
    href: "/dashboard/work-types",
    label: "Work Types",
    icon: LaptopIcon,
    permission: "work_types.view",
  },
  {
    href: "/dashboard/rotating-work-types",
    label: "Rotating Work Types",
    icon: RepeatIcon,
    permission: "rotating_work_types.view",
  },
  {
    href: "/dashboard/employee-types",
    label: "Employee Types",
    icon: IdCardIcon,
    permission: "employee_types.view",
  },
  {
    href: "/dashboard/disciplinary-action-types",
    label: "Disciplinary Action Types",
    icon: ShieldIcon,
    permission: "disciplinary_action_types.view",
  },
  {
    href: "/dashboard/employee-tags",
    label: "Employee Tags",
    icon: AwardIcon,
    permission: "employee_tags.view",
  },
  {
    href: "/dashboard/attendance-reasons",
    label: "Attendance Reasons",
    icon: ClipboardListIcon,
    permission: "attendance_reasons.view",
  },
  {
    href: "/dashboard/employee-shifts",
    label: "Shifts",
    icon: ListChecksIcon,
    permission: "shifts.view",
  },
  {
    href: "/dashboard/rotating-shifts",
    label: "Rotating Shifts",
    icon: RepeatIcon,
    permission: "shifts.view",
  },
  {
    href: "/dashboard/attendance",
    label: "Attendance",
    icon: ClockIcon,
    permission: "attendance.view",
  },
  // Self-service — every employee applies for their own leave (see
  // dashboard/leave-applications/page.tsx's header comment). Gated on
  // leave.view rather than a catalog permission since that's the key the
  // default Employee role template already grants (see
  // default-role-templates.ts's EMPLOYEE_KEYS).
  {
    href: "/dashboard/leave-applications",
    label: "My Leave",
    icon: PlaneIcon,
    permission: "leave.view",
  },
  {
    href: "/dashboard/leave-types",
    label: "Leave Types",
    icon: CalendarRangeIcon,
    permission: "leave_types.view",
  },
  {
    href: "/dashboard/holiday-calendars",
    label: "Holiday Calendars",
    icon: CalendarDaysIcon,
    permission: "holiday_calendars.view",
  },
  {
    href: "/dashboard/leave-ledger",
    label: "Leave Balances",
    icon: ScaleIcon,
    permission: "leave.adjust",
  },
  {
    href: "/dashboard/leave-restrictions",
    label: "Leave Restrictions",
    icon: BanIcon,
    permission: "leave_restrictions.view",
  },
  { href: "/dashboard/org-chart", label: "Org Chart", icon: GitBranchIcon, permission: "employees.view" },
  { href: "/dashboard/roles", label: "Roles", icon: ShieldIcon, permission: "roles.view" },
  {
    href: "/dashboard/permissions",
    label: "Permissions",
    icon: KeyRoundIcon,
    permission: "permissions.view",
  },
  {
    href: "/dashboard/settings",
    label: "Settings",
    icon: SettingsIcon,
    anyPermission: [
      "general_settings.view",
      "employee_settings.view",
      "attendance_settings.view",
      "mail_settings.view",
    ],
  },
  { href: "/dashboard/audit-log", label: "Audit Log", icon: HistoryIcon, permission: "audit_log.view" },
  { href: "/dashboard/jobs", label: "Background Jobs", icon: ListChecksIcon, permission: "jobs.view" },
  { href: "/dashboard/email-templates", label: "Email Templates", icon: MailIcon, permission: "email_templates.view" },
  { href: "/dashboard/email-log", label: "Email Send Log", icon: SendIcon, permission: "email_log.view" },
  { href: "/dashboard/employee-groups", label: "Employee Groups", icon: UsersRoundIcon, permission: "employee_groups.view" },
  // internal_mail only defines a "create" action (see module-registry.ts —
  // sending mail has no separate "view" concept), so the nav link is gated
  // on that instead of a .view key that doesn't exist for this module.
  { href: "/dashboard/mail", label: "Internal Mail", icon: MailPlusIcon, permission: "internal_mail.create" },
  { href: "/dashboard/employee-of-month", label: "Employee of the Month", icon: AwardIcon, permission: "employee_of_month.view" },
] as const

export function AppSidebar({
  user,
  companies,
  initialCompanyId,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user: { name: string; email: string; avatar: string; isSuperAdmin: boolean }
  // For a Super Admin: every company on the platform. For a regular
  // employee: only the companies they hold an active membership in (and
  // only passed at all when there's more than one — see
  // app/dashboard/layout.tsx — otherwise there's nothing to switch between).
  companies?: CompanySwitcherOption[]
  initialCompanyId?: string
}) {
  const { isSuperAdmin, has, hasAny } = usePermission()
  const visibleAdminItems = ADMIN_NAV_ITEMS.filter((item) =>
    "anyPermission" in item ? hasAny([...item.anyPermission]) : has(item.permission)
  )
  const showAdminGroup = isSuperAdmin || visibleAdminItems.length > 0

  const pathname = usePathname()
  // Exact match for Dashboard (it'd otherwise match every /dashboard/* route
  // as a prefix); prefix match for the rest so a detail/edit route nested
  // under e.g. /dashboard/employees still highlights "Employees" as current.
  const isNavItemActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        {user.isSuperAdmin || (companies && companies.length > 0) ? (
          <CompanySwitcher
            companies={companies ?? []}
            initialCompanyId={initialCompanyId}
            allowAllCompanies={user.isSuperAdmin}
          />
        ) : (
          // Reached now only when a non-Super-Admin has *zero* memberships
          // (an unassigned/orphaned employee — see company-membership docs).
          // This used to render unconditionally for anyone with <=1
          // membership and hardcoded "Web Castle"/"HRM Admin" as static app
          // branding — harmless while WebCastle was the only real tenant,
          // but wrong for every other company's employees (found via
          // susu@zoople.in seeing "Web Castle" in her own sidebar while
          // actually working in Zoople). Fixed properly by having
          // layout.tsx pass `companies` for any employee with >=1
          // membership (not just >1), so CompanySwitcher itself — which
          // already renders a single company correctly — handles that case
          // instead of this hardcoded fallback.
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" render={<Link href="/dashboard" />}>
                <div className="flex aspect-square size-10 shrink-0 items-center justify-center">
                  <Building2Icon className="size-6" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">No company assigned</span>
                  <span className="truncate text-xs text-muted-foreground">HRM Admin</span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Platform</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={isNavItemActive("/dashboard")}
                render={<Link href="/dashboard" />}
              >
                <LayoutDashboardIcon />
                <span>Dashboard</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            {/* Personal to every employee, no permission gate — same as the
                notification bell. See approval.routes.ts's header comment. */}
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={isNavItemActive("/dashboard/approvals")}
                render={<Link href="/dashboard/approvals" />}
              >
                <CheckCheckIcon />
                <span>Approvals</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        {showAdminGroup && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarMenu>
              {visibleAdminItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    isActive={isNavItemActive(item.href)}
                    render={<Link href={item.href} />}
                  >
                    <item.icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
