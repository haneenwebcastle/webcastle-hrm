"use client"

import * as React from "react"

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

const ADMIN_NAV_ITEMS = [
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
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user: { name: string; email: string; avatar: string; isSuperAdmin: boolean }
  companies?: Company[]
}) {
  const { isSuperAdmin, has } = usePermission()
  const visibleAdminItems = ADMIN_NAV_ITEMS.filter((item) => has(item.permission))
  const showAdminGroup = isSuperAdmin || visibleAdminItems.length > 0

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        {user.isSuperAdmin ? (
          <CompanySwitcher companies={companies ?? []} />
        ) : (
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" render={<a href="/dashboard" />}>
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
              <SidebarMenuButton render={<a href="/dashboard" />}>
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
              {isSuperAdmin && (
                <SidebarMenuItem>
                  <SidebarMenuButton render={<a href="/dashboard/companies" />}>
                    <Building2Icon />
                    <span>Companies</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
              {visibleAdminItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton render={<a href={item.href} />}>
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
