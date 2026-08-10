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
  let user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  let initialCompanyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  // A non-Super-Admin with no company resolved yet (no cookie/header sent —
  // e.g. their very first page load ever, or a stale cookie pointing at a
  // company they've since left) but at least one active membership: default
  // onto the first one so they land with real nav/permissions instead of the
  // permission-less "no company resolved" state. A Server Component render
  // can't set the cookie itself (that requires a Server Action/Route
  // Handler), so this re-fetches `/auth/me` with an explicit header just to
  // fix *this* render — the client-side effect in company-switcher.tsx is
  // what actually persists the pick for subsequent requests.
  if (!user.isSuperAdmin && !user.role && user.memberships.length > 0) {
    const fallbackCompanyId = user.memberships[0].companyId
    const refetched = await getCurrentUser(fallbackCompanyId)
    if (refetched) {
      user = refetched
      initialCompanyId = fallbackCompanyId
    }
  }

  const companies = user.isSuperAdmin
    ? (await listCompanies((await getSessionToken()) ?? "", { limit: 100 })).items
    // Pass this for ANY membership count >= 1, not just > 1 — even a
    // single-membership employee needs their real company name/logo shown
    // somewhere. It used to be gated on > 1 on the theory that "nothing to
    // switch between" means "don't bother," but that pushed every such
    // employee onto app-sidebar.tsx's hardcoded "Web Castle" fallback
    // instead, which is wrong for every company but WebCastle (found via
    // susu@zoople.in). CompanySwitcher already renders a single company
    // correctly with no dropdown confusion (allowAllCompanies is false for
    // non-superadmins either way), so let it handle this case too.
    : user.memberships.length > 0
      ? user.memberships.map((m) => ({ id: m.companyId, name: m.companyName }))
      : undefined

  return (
    <PermissionProvider isSuperAdmin={user.isSuperAdmin} permissions={user.permissions}>
      <SidebarProvider
        style={
          {
            // 64 * 0.25rem (Tailwind's --spacing base unit) = 16rem — nudged
            // back up from 60 (15rem) per feedback that 15rem felt a touch
            // too tight after the chevron-centering fix. This inline
            // override wins over the SIDEBAR_WIDTH default in ui/sidebar.tsx's
            // SidebarProvider (its own `style` prop spreads `...style`
            // last), so it's the one that actually needs editing to change
            // the rendered width.
            "--sidebar-width": "calc(var(--spacing) * 62)",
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
