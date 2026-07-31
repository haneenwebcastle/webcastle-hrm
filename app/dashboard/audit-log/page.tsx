import { redirect } from "next/navigation"

import { AuditLogViewer } from "@/components/audit-log-viewer"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("audit_log.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1

  // Audit entries are always per-tenant (see audit-log.controller.ts) — a
  // Super Admin must pick a company via the same sidebar switcher every
  // other superadmin-only-by-default page reads from (see
  // companies-table.tsx); a non-superadmin's own company is used
  // automatically server-side regardless of this cookie.
  const initialCompanyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !initialCompanyId) {
    return (
      <>
        <SiteHeader title="Audit Log" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view its audit log.
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      <SiteHeader title="Audit Log" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <AuditLogViewer initialPage={page} companyId={initialCompanyId} />
      </div>
    </>
  )
}
