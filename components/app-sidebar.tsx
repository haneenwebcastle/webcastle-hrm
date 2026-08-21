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
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { NavHoverFlyout } from "@/components/nav-hover-flyout"
import { usePermission } from "@/lib/permissions"
import {
  AwardIcon,
  Building2Icon,
  BriefcaseIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  BanIcon,
  BarChart3Icon,
  CheckCheckIcon,
  ChevronRightIcon,
  ClipboardListIcon,
  FingerprintIcon,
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
  PartyPopperIcon,
  PlaneIcon,
  RepeatIcon,
  ScaleIcon,
  SendIcon,
  SettingsIcon,
  ShieldIcon,
  UsersIcon,
  UsersRoundIcon,
  WalletIcon,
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
//
// Grouped (rather than one flat 28-item "Admin" list) once the catalog grew
// past Phase 4/5/6 — a role that only holds, say, leave permissions
// shouldn't have to scan past 20 unrelated items to find "Leave Types."
// Each group renders only if at least one of its items is visible to the
// current actor (see visibleGroups below), so a narrowly-scoped role still
// gets a short, relevant sidebar, not empty section headers.
// Each group also carries its own `icon` — unused while the sidebar is
// expanded (the text label is enough there), but it's what represents the
// *entire group* as a single button when the sidebar itself is collapsed to
// its icon rail (see AppSidebar's collapsed-rail branch below): rather than
// dump every item's icon into one flat undifferentiated stack, GitLab's
// sidebar collapses each section down to one icon that reveals its items in
// a hover flyout — this is the icon that stands in for that section.
const NAV_GROUPS = [
  {
    label: "Organization",
    icon: Building2Icon,
    items: [
      { href: "/dashboard/companies", label: "Companies", icon: Building2Icon, permission: "company.view" },
      { href: "/dashboard/employees", label: "Employees", icon: UsersIcon, permission: "employees.view" },
      { href: "/dashboard/org-chart", label: "Org Chart", icon: GitBranchIcon, permission: "employees.view" },
      { href: "/dashboard/departments", label: "Departments", icon: NetworkIcon, permission: "departments.view" },
      // Permission key stays "designations" — see apis's module-registry.ts
      // comment on why this module (Job Position in the roadmap's naming)
      // wasn't given a fresh key.
      { href: "/dashboard/job-positions", label: "Job Positions", icon: IdCardIcon, permission: "designations.view" },
      { href: "/dashboard/job-roles", label: "Job Roles", icon: BriefcaseIcon, permission: "job_roles.view" },
      { href: "/dashboard/employee-groups", label: "Employee Groups", icon: UsersRoundIcon, permission: "employee_groups.view" },
    ],
  },
  {
    label: "Employee Configuration",
    icon: LaptopIcon,
    items: [
      { href: "/dashboard/work-types", label: "Work Types", icon: LaptopIcon, permission: "work_types.view" },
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
      { href: "/dashboard/employee-tags", label: "Employee Tags", icon: AwardIcon, permission: "employee_tags.view" },
    ],
  },
  {
    label: "Attendance",
    icon: ClockIcon,
    items: [
      { href: "/dashboard/attendance", label: "Attendance", icon: ClockIcon, permission: "attendance.view" },
      // Cross-employee lookup — gated on attendance.view_all, NOT
      // attendance.view (which every employee gets by default for their own
      // self-service "Attendance" page above). Previously shared the same
      // key, so there was no way to grant one without the other — see
      // apis's module-registry.ts's "attendance" module comment.
      {
        href: "/dashboard/employee-attendance",
        label: "Employee Attendance",
        icon: CalendarDaysIcon,
        permission: "attendance.view_all",
      },
      {
        href: "/dashboard/attendance-reasons",
        label: "Attendance Reasons",
        icon: ClipboardListIcon,
        permission: "attendance_reasons.view",
      },
      {
        href: "/dashboard/attendance-devices",
        label: "Punch Devices",
        icon: FingerprintIcon,
        permission: "attendance_devices.view",
      },
      { href: "/dashboard/employee-shifts", label: "Shifts", icon: ListChecksIcon, permission: "shifts.view" },
      { href: "/dashboard/rotating-shifts", label: "Rotating Shifts", icon: RepeatIcon, permission: "shifts.view" },
    ],
  },
  {
    label: "Leave",
    icon: PlaneIcon,
    items: [
      // Self-service — every employee applies for their own leave (see
      // dashboard/leave-applications/page.tsx's header comment). Gated on
      // leave.view rather than a catalog permission since that's the key the
      // default Employee role template already grants (see
      // default-role-templates.ts's EMPLOYEE_KEYS).
      { href: "/dashboard/leave-applications", label: "My Leave", icon: PlaneIcon, permission: "leave.view" },
      // Self-service — every employee's own holiday list (department
      // calendar, or company Default if none set). Same leave.view carve-out
      // as "My Leave" above; deliberately separate from the admin "Holiday
      // Calendars" management page below (no calendar picker, no
      // cross-department preview — confirmed design, see
      // holiday.service.ts's getMyHolidays).
      { href: "/dashboard/my-holidays", label: "My Holidays", icon: PartyPopperIcon, permission: "leave.view" },
      { href: "/dashboard/leave-types", label: "Leave Types", icon: CalendarRangeIcon, permission: "leave_types.view" },
      {
        href: "/dashboard/holiday-calendars",
        label: "Holiday Calendars",
        icon: CalendarDaysIcon,
        permission: "holiday_calendars.view",
      },
      { href: "/dashboard/leave-ledger", label: "Leave Balances", icon: ScaleIcon, permission: "leave.adjust" },
      {
        href: "/dashboard/leave-restrictions",
        label: "Leave Restrictions",
        icon: BanIcon,
        permission: "leave_restrictions.view",
      },
      // Every employee can see their own department's calendar (same
      // leave.view carve-out as "My Leave" above — see
      // apis's leave-application.service.ts's getTeamLeaveCalendar).
      { href: "/dashboard/leave-calendar", label: "Leave Calendar", icon: CalendarClockIcon, permission: "leave.view" },
      // Gated on leave.export — the same key the report endpoints require
      // server-side (leave-report.routes.ts), not a new permission.
      { href: "/dashboard/leave-reports", label: "Leave Reports", icon: BarChart3Icon, permission: "leave.export" },
    ],
  },
  {
    label: "Communication",
    icon: MailIcon,
    items: [
      { href: "/dashboard/email-templates", label: "Email Templates", icon: MailIcon, permission: "email_templates.view" },
      { href: "/dashboard/email-log", label: "Email Send Log", icon: SendIcon, permission: "email_log.view" },
      // internal_mail only defines a "create" action (see module-registry.ts
      // — sending mail has no separate "view" concept), so the nav link is
      // gated on that instead of a .view key that doesn't exist.
      { href: "/dashboard/mail", label: "Internal Mail", icon: MailPlusIcon, permission: "internal_mail.create" },
      {
        href: "/dashboard/employee-of-month",
        label: "Employee of the Month",
        icon: AwardIcon,
        permission: "employee_of_month.view",
      },
    ],
  },
  {
    label: "Payroll",
    icon: WalletIcon,
    items: [
      {
        href: "/dashboard/salary-components",
        label: "Salary Components",
        icon: WalletIcon,
        permission: "salary_components.view",
      },
      {
        href: "/dashboard/salary-structures",
        label: "Salary Structures",
        icon: WalletIcon,
        permission: "salary_structures.view",
      },
      { href: "/dashboard/payroll-runs", label: "Payroll Runs", icon: WalletIcon, permission: "payroll.view" },
      {
        href: "/dashboard/payroll-history",
        label: "Payroll History",
        icon: HistoryIcon,
        permission: "payroll.view",
      },
    ],
  },
  {
    label: "Management",
    icon: ShieldIcon,
    items: [
      { href: "/dashboard/roles", label: "Roles", icon: ShieldIcon, permission: "roles.view" },
      { href: "/dashboard/permissions", label: "Permissions", icon: KeyRoundIcon, permission: "permissions.view" },
    ],
  },
  {
    label: "System",
    icon: SettingsIcon,
    items: [
      {
        href: "/dashboard/settings",
        label: "Settings",
        icon: SettingsIcon,
        anyPermission: [
          "general_settings.view",
          "employee_settings.view",
          "attendance_settings.view",
          "mail_settings.view",
          "statutory_settings.view",
        ],
      },
      { href: "/dashboard/audit-log", label: "Audit Log", icon: HistoryIcon, permission: "audit_log.view" },
      { href: "/dashboard/jobs", label: "Background Jobs", icon: ListChecksIcon, permission: "jobs.view" },
    ],
  },
] as const

// FINAL VERSION — margin-based "bleed the pill" tricks are retired for good
// (they hit CSS's over-constrained-margin rule with w-full, discarding the
// margin-right we specified and misaligning the chevron from the switcher —
// see git history on this file for the full postmortem if this ever needs
// revisiting). Instead, the 8px total inset the switcher already uses
// (SidebarHeader's own p-2) is now split in half between two places that
// use plain padding only, never margin:
//   - SidebarGroup's wrapper padding: px-2 → px-1 (4px) — see its 3 usages
//     below and "Platform"'s label (also px-1 now, was p-0).
//   - This row's own padding: px-1 (4px), via has-[>svg:first-child]:pl-1
//     for the conditional-icon-padding override (same reason as below).
// 4 + 4 = 8, matching the switcher's total exactly, and the icon now sits
// 4px inside its own pill edge instead of flush against it — real
// breathing room, zero margin tricks, nothing that can silently get
// overridden by the browser.
//
// Applied verbatim to every top-level sidebar row that isn't a
// rail-collapsed icon square: Dashboard, Approvals, and every group's
// trigger row. h-7 matches sidebarMenuButtonVariants' own h-7 exactly
// (ui/sidebar.tsx) so every row is the same height regardless of whether
// it's a real SidebarMenuButton or a bare CollapsibleTrigger.
// has-[>svg:first-child]:pl-1 overrides sidebarMenuButtonVariants'
// conditional `has-[>svg:first-child]:pl-2.5` rule (fires because
// Dashboard/Approvals render a bare <svg> as their literal first child) —
// a different CSS selector than plain px-1, so px-1 alone wouldn't cancel
// it. NOT applied to the rail-collapsed group button (forced into a fixed
// icon square by `group-data-[collapsible=icon]:size-8! p-2!`, a genuinely
// different shape). rounded-sm/hover: gives CollapsibleTrigger (a bare
// base-ui Trigger with zero built-in styling) the same hover pill
// SidebarMenuButton already has for free — harmless no-op on the button.
// group-data-[collapsible=icon]:mx-auto — when the whole sidebar is
// collapsed to a rail, sidebarMenuButtonVariants forces Dashboard/Approvals
// into a fixed size-8 square with `!important` (ui/sidebar.tsx), which
// drops the w-full above; a fixed-width block box with no auto margin sits
// flush left in its row instead of centered, so it read as off-center next
// to the group icons below it (same fix as the rail group icon buttons,
// see their own mx-auto below).
const SIDEBAR_ROW_CLASS = "flex h-7 w-full items-center gap-2 px-1 has-[>svg:first-child]:pl-1 rounded-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:mx-auto"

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
  const { has, hasAny } = usePermission()
  const { state: sidebarState } = useSidebar()
  const isRailCollapsed = sidebarState === "collapsed"
  const isItemVisible = (item: (typeof NAV_GROUPS)[number]["items"][number]) =>
    "anyPermission" in item ? hasAny([...item.anyPermission]) : has(item.permission)
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(isItemVisible),
  })).filter((group) => group.items.length > 0)

  const pathname = usePathname()

  // Collapsed/expanded state per group, remembered across reloads (a
  // narrowly-scoped role might only ever touch one group, so re-expanding
  // every group on every navigation would be annoying). Defaults to
  // *collapsed* — matching GitLab's own sidebar, which opens with every
  // section closed and lets the hover flyout (see NavHoverFlyout above) do
  // the browsing until something is actually clicked.
  //
  // The group containing the current route is auto-opened once, on first
  // load only (the seeding effect below) — so landing on a deep link
  // doesn't hide the active item — but that's a one-time default, not a
  // standing rule: it only fires when there's no stored preference yet for
  // that group. Once a user has toggled a group (open OR closed), their
  // choice is what persists, even while that group's own page is the one
  // currently open — a previous version forced the group open for as long
  // as its page was active, which meant you could never actually collapse
  // it while looking at one of its pages; that's the bug this fixes.
  const STORAGE_KEY = "hrm-sidebar-open-groups"
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({})
  const isNavItemActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)

  React.useEffect(() => {
    let stored: Record<string, boolean> = {}
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) stored = JSON.parse(raw)
    } catch {
      // Ignore malformed/missing storage — falls back to "everything closed."
    }
    const seeded = { ...stored }
    for (const group of NAV_GROUPS) {
      if (seeded[group.label] === undefined && group.items.some((item) => isNavItemActive(item.href))) {
        seeded[group.label] = true
      }
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpenGroups(seeded)
    // Deliberately runs once on mount only — this seeds the *initial*
    // open/closed state from the page you landed on, it isn't meant to
    // re-run and re-force anything open every time you navigate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Separate from the mount-only seeding effect above: that one only ever
  // fires once, so clicking an item inside a *collapsed* group's hover
  // flyout (see NavHoverFlyout) navigated you to the right page but left
  // the group itself collapsed — the flyout closes (see its own pathname
  // effect) but nothing was expanding the section behind it, so the newly
  // active item was invisible until you manually clicked the title open.
  // This re-runs on every navigation and, unlike the seeding effect,
  // unconditionally force-opens whichever group contains the new active
  // route — landing on/navigating to a page should always reveal it in
  // the expanded list, even if you'd previously collapsed that group.
  React.useEffect(() => {
    const activeGroup = NAV_GROUPS.find((group) => group.items.some((item) => isNavItemActive(item.href)))
    if (!activeGroup) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpenGroups((prev) => {
      if (prev[activeGroup.label]) return prev
      const next = { ...prev, [activeGroup.label]: true }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Best-effort persistence only.
      }
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  const isGroupOpen = (label: string) => openGroups[label] ?? false

  const toggleGroup = (label: string, currentlyOpen: boolean) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [label]: !currentlyOpen }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Best-effort persistence only.
      }
      return next
    })
  }

  return (
    <Sidebar collapsible="icon" {...props}>
      {/* p-1 (was the default p-2, see ui/sidebar.tsx) — paired with px-1 on
          the switcher/fallback button below: splitting the 8px total inset
          in half between wrapper and row is the exact same technique used
          for SidebarGroup/SIDEBAR_ROW_CLASS (see that constant's comment),
          giving the switcher's own pill real breathing room around its
          avatar without changing the avatar's total distance from the
          sidebar's true edge (4 + 4 = 8, same as before, same as every
          group row). */}
      <SidebarHeader className="p-1">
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
              <SidebarMenuButton size="lg" render={<Link href="/dashboard" />} className="px-1 group-data-[collapsible=icon]:justify-center">
                <div className="flex aspect-square size-10 shrink-0 items-center justify-center">
                  <Building2Icon className="size-6" />
                </div>
                {/* group-data-[collapsible=icon]:hidden — without this, this
                    div's flex-1 keeps claiming all the free space in rail
                    mode even though it's visually clipped, which leaves
                    zero free space for justify-center to redistribute and
                    the avatar never actually centers. Same reasoning as the
                    hidden chevron below. */}
                <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                  <span className="truncate font-medium">No company assigned</span>
                  <span className="truncate text-xs text-muted-foreground">HRM Admin</span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="px-1 py-0">
          {/* p-0 — matches SIDEBAR_ROW_CLASS's final px-0 (see its
              comment): zero of its own, relying purely on SidebarGroup's
              own wrapper inset, same as Dashboard/Approvals/every group
              title. */}
          <SidebarGroupLabel className="px-1 text-sm text-sidebar-foreground">Platform</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={isNavItemActive("/dashboard")}
                render={<Link href="/dashboard" />}
                className={SIDEBAR_ROW_CLASS}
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
                className={SIDEBAR_ROW_CLASS}
              >
                <CheckCheckIcon />
                <span>Approvals</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        {/* GitLab draws a hairline between its "Pinned/More features" block
            and the collapsible section list below it — this is that line.
            SidebarSeparator is the shared primitive already used elsewhere
            for the exact same purpose (see ui/sidebar.tsx). */}
        {/* mx-auto w-6 (overriding the default mx-2/w-auto — see
            ui/sidebar.tsx) so the line itself is centered and only as wide
            as the icon column in rail-collapsed mode, instead of stretching
            edge-to-edge of the whole (much wider) rail. */}
        <SidebarSeparator className="my-1 mx-auto w-6" />
        {visibleGroups.map((group) => {
          // Rail mode (sidebar itself collapsed to icons — collapsible="icon"
          // above): there's no room for a text label or an inline-expanding
          // list, so the whole group collapses to a single icon button that
          // stands in for it; hovering reveals its items in a flyout. This
          // mirrors GitLab's collapsed rail exactly (Build/Deploy/etc. each
          // render as one icon that flies out its sub-items on hover) rather
          // than the shadcn default of flattening every item into one
          // undifferentiated icon stack.
          if (isRailCollapsed) {
            // Whether the page currently open lives inside this group — in
            // rail mode the group is represented by one icon with no visible
            // label at all, so this is the only way the rail can show "this
            // is the section you're in," same idea as isGroupOpen's
            // force-expand-if-active check for the expanded sidebar.
            const groupIsActive = group.items.some((item) => isNavItemActive(item.href))
            return (
              <SidebarGroup key={group.label} className="px-1 py-0">
                <SidebarMenu>
                  <SidebarMenuItem>
                    {/* No `tooltip` prop here — NavHoverFlyout already
                        surfaces the group label as the flyout's own header,
                        so a second plain-text tooltip on top would just be
                        two overlapping hover popups saying the same thing. */}
                    {/* mx-auto on the button below — this branch only ever
                        renders in rail mode, where sidebarMenuButtonVariants
                        forces a fixed size-8 square; a fixed-width block box
                        with no auto margin sits flush left in its row
                        rather than centered, which is why the icon column
                        read as off-center. */}
                    <NavHoverFlyout
                      trigger={
                        <SidebarMenuButton isActive={groupIsActive} className="mx-auto">
                          <group.icon />
                          <span className="truncate">{group.label}</span>
                        </SidebarMenuButton>
                      }
                    >
                      <div className="truncate px-2 py-1.5 text-xs font-medium text-muted-foreground">
                        {group.label}
                      </div>
                      {/* Icon only on the group's own trigger button above —
                          GitLab's flyout items are plain indented text, no
                          per-item icon (screenshot reference: Activity/
                          Members/Labels under "Manage" have none either). */}
                      {group.items.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          // rounded-sm (was rounded-xl) matches the main
                          // pill's own rounding exactly (sidebarMenuButtonVariants
                          // in ui/sidebar.tsx, and SIDEBAR_ROW_CLASS). h-7
                          // (was auto height via py-1.5) matches the main
                          // pill's height too, for the same "every pill in
                          // this sidebar is the same shape" consistency —
                          // this flyout item was the last place still using
                          // the old, bigger, more-rounded shape.
                          className="flex h-7 items-center truncate rounded-sm px-2 text-sm whitespace-nowrap hover:bg-accent hover:text-accent-foreground data-active:bg-accent data-active:text-accent-foreground"
                          data-active={isNavItemActive(item.href) || undefined}
                        >
                          {item.label}
                        </Link>
                      ))}
                    </NavHoverFlyout>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroup>
            )
          }

          // Expanded sidebar: the group is a normal click-to-expand section
          // (smoothly animated — see ui/collapsible.tsx). While it's
          // collapsed, hovering its header also previews the items in the
          // same flyout style as rail mode, so a user can peek without
          // committing to expanding the whole section (GitLab does the same
          // — screenshot reference: hovering "Manage" flies out
          // Activity/Members/Labels even before it's clicked open). Once
          // expanded inline, the flyout is suppressed — the items are
          // already sitting right there.
          const open = isGroupOpen(group.label)
          return (
            <Collapsible key={group.label} open={open} onOpenChange={() => toggleGroup(group.label, open)}>
              <SidebarGroup className="px-1 py-0">
                <NavHoverFlyout
                  disabled={open}
                  trigger={
                    <CollapsibleTrigger className={SIDEBAR_ROW_CLASS}>
                      {/* Icon lives on the main title only — GitLab's own
                          sidebar has no per-item icon in the expanded list,
                          just the section header (see the CollapsibleContent
                          items below, which are icon-less to match). Also
                          overrides SidebarGroupLabel's default text-xs/70%-
                          opacity styling (see ui/sidebar.tsx) so the title
                          renders at the exact same font/size as its items,
                          not as a smaller muted caption — plus `truncate`
                          so a long label like "Employee Configuration"
                          elides with "…" instead of wrapping to a second
                          line. */}
                      <group.icon className="size-4 shrink-0 text-sidebar-foreground/70" />
                      <SidebarGroupLabel className="flex-1 min-w-0 truncate cursor-pointer p-0 text-sm font-medium text-sidebar-foreground">
                        {group.label}
                      </SidebarGroupLabel>
                      {/* This isn't actually a flex cross-axis bug — items-
                          center DOES align both boxes to the same row
                          center. It's a text-rendering thing: a 14px SVG
                          square is visually symmetric top-to-bottom, but
                          text-sm's line box (20px) has "half-leading" split
                          above/below the actual glyph, and most fonts'
                          glyphs (no descenders in "Organization" etc.) sit
                          visually a hair above true center of their own
                          line box. So a geometrically-centered icon reads
                          as sitting slightly higher than the text next to
                          it. translate-y-px nudges the icon down by 1px to
                          compensate — a standard fix for icon/text baseline
                          mismatches, not a layout bug. */}
                      <ChevronRightIcon
                        className={`size-3.5 shrink-0 translate-y-px text-sidebar-foreground/50 transition-transform ${open ? "rotate-90" : ""}`}
                      />
                    </CollapsibleTrigger>
                  }
                >
                  {group.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      // rounded-sm/h-7 — same fix as the "Platform" flyout
                      // list above (see its comment): matches the main
                      // pill's shape exactly instead of the old bigger,
                      // more-rounded one.
                      className="flex h-7 items-center truncate rounded-sm px-2 text-sm whitespace-nowrap hover:bg-accent hover:text-accent-foreground data-active:bg-accent data-active:text-accent-foreground"
                      data-active={isNavItemActive(item.href) || undefined}
                    >
                      {item.label}
                    </Link>
                  ))}
                </NavHoverFlyout>
                <CollapsibleContent>
                  <SidebarMenu>
                    {group.items.map((item) => (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          isActive={isNavItemActive(item.href)}
                          render={<Link href={item.href} />}
                          // pl-7 (28px), NOT pl-8 — easy off-by-one here:
                          // this button's own box already starts at
                          // SidebarGroup's px-1 (4px) inset (same wrapper as
                          // the title), so this pl only needs to cover the
                          // REMAINING distance to the title's text: title
                          // text sits at wrapper's 4px + SIDEBAR_ROW_CLASS's
                          // own px-1 (4px) + size-4 icon (16px) + gap-2
                          // (8px) = 32px from the true edge, and this
                          // button's own text sits at wrapper's 4px + this
                          // pl. 32 - 4 = 28 = pl-7. (pl-8 double-counted the
                          // wrapper's 4px, landing 4px too far right — the
                          // "collapsed items start position" bug.)
                          className="pl-7 font-normal"
                        >
                          <span className="truncate whitespace-nowrap">{item.label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          )
        })}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
