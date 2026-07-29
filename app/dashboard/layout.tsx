import { redirect } from "next/navigation"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { listCompanies } from "@/lib/api"
import { getCurrentUser, getSessionToken } from "@/lib/session"
import { PermissionProvider } from "@/lib/permissions"

/**
 * Shared shell for every /dashboard/** page: the actual (verified, not just
 * cookie-presence) auth check, the sidebar, and the PermissionProvider every
 * usePermission()/HasPermission call under this tree relies on. Individual
 * pages still do their own `getCurrentUser()` + permission check for
 * page-specific authorization (see app/dashboard/companies/page.tsx) — this
 * layout only guarantees "signed in," not "allowed to see this particular page."
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  // Only superadmins can list companies at the API level, and only they see
  // the company switcher — skip the call entirely for everyone else.
  const companies = user.isSuperAdmin
    ? (await listCompanies((await getSessionToken()) ?? "", { limit: 100 })).items
    : undefined

  // Cookie-derived (see lib/company-cookie.ts) — passed down so the sidebar
  // switcher can render the actual selected company on the very first paint
  // instead of "All Companies" for a moment while the client-side Zustand
  // store (async encrypted-localStorage rehydration) catches up.
  const initialCompanyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  return (
    <PermissionProvider isSuperAdmin={user.isSuperAdmin} permissions={user.permissions}>
      <SidebarProvider
        style={
          {
            "--sidebar-width": "calc(var(--spacing) * 72)",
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
