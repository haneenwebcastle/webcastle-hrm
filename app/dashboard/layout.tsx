import { redirect } from "next/navigation"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { listCompanies } from "@/lib/api"
import { getCurrentUser, getSessionToken } from "@/lib/session"
import { PermissionProvider } from "@/lib/permissions"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  const companies = user.isSuperAdmin
    ? (await listCompanies((await getSessionToken()) ?? "", { limit: 100 })).items
    : undefined
  const initialCompanyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  return (
    <PermissionProvider isSuperAdmin={user.isSuperAdmin} permissions={user.permissions}>
      <SidebarProvider
        style={
          {
            "--sidebar-width": "calc(var(--spacing) * 55)",
            "--header-height": "calc(var(--spacing) * 12)",
          } as React.CSSProperties
        }
      >
        <AppSidebar
          variant="inset"
          user={{
            name: user.name,
            email: user.email,
            avatar: user.avatarUrl ?? "/avatars/shadcn.jpg",
            isSuperAdmin: user.isSuperAdmin,
          }}
          companies={companies}
          initialCompanyId={initialCompanyId}
        />
        <SidebarInset>{children}</SidebarInset>
      </SidebarProvider>
    </PermissionProvider>
  )
}
