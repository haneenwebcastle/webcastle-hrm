import { redirect } from "next/navigation"

import { EmailLogTable } from "@/components/email-log-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

export default async function EmailLogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("email_log.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1

  // Every EmailLog row belongs to exactly one company (see
  // email-log.service.ts) — unlike jobs, there's no unscoped platform-level
  // view for a Super Admin, so a company must be selected via the switcher.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Email Send Log" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view its email send log.
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      <SiteHeader title="Email Send Log" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <EmailLogTable initialPage={page} companyId={companyId ?? undefined} />
      </div>
    </>
  )
}
