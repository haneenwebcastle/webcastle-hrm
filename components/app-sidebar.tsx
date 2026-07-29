"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { CompanySwitcher } from "@/components/company-switcher"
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
import type { Company } from "@/lib/api"
import { usePermission } from "@/lib/permissions"
import {
  Building2Icon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  ShieldIcon,
  UsersIcon,
} from "lucide-react"

// Companies is permission-gated like every other item here (company.view) —
// not a hardcoded isSuperAdmin check. A Super Admin sees every company on
// /dashboard/companies (has() always returns true for them — see
// lib/permissions.tsx); anyone else with company.view sees the same page,
// scoped server-side to just their own company (see
// apis/src/modules/company/company.service.ts's listCompanies).
const ADMIN_NAV_ITEMS = [
  { href: "/dashboard/companies", label: "Companies", icon: Building2Icon, permission: "company.view" },
  { href: "/dashboard/users", label: "Users", icon: UsersIcon, permission: "users.view" },
  { href: "/dashboard/roles", label: "Roles", icon: ShieldIcon, permission: "roles.view" },
  {
    href: "/dashboard/permissions",
    label: "Permissions",
    icon: KeyRoundIcon,
    permission: "permissions.view",
  },
] as const

export function AppSidebar({
  user,
  companies,
  initialCompanyId,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user: { name: string; email: string; avatar: string; isSuperAdmin: boolean }
  companies?: Company[]
  initialCompanyId?: string
}) {
  const { isSuperAdmin, has } = usePermission()
  const visibleAdminItems = ADMIN_NAV_ITEMS.filter((item) => has(item.permission))
  const showAdminGroup = isSuperAdmin || visibleAdminItems.length > 0

  const pathname = usePathname()
  // Exact match for Dashboard (it'd otherwise match every /dashboard/* route
  // as a prefix); prefix match for the rest so a detail/edit route nested
  // under e.g. /dashboard/users still highlights "Users" as current.
  const isNavItemActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        {user.isSuperAdmin ? (
          <CompanySwitcher companies={companies ?? []} initialCompanyId={initialCompanyId} />
        ) : (
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" render={<Link href="/dashboard" />}>
                <div className="flex aspect-square size-10 shrink-0 items-center justify-center">
                  <img
                    src="/webcastle-logo.png"
                    alt="Web Castle Logo"
                    className="size-9 object-contain"
                  />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">Web Castle</span>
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
