import { LeaveLedgerPanel } from "@/components/leave-ledger-panel"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"
import { redirect } from "next/navigation"

// Admin-only leave balance setup/correction screen — gated on "leave.adjust"
// (see leave-ledger.routes.ts), the same permission the backend enforces on
// POST /leave-transactions/adjust. Unlike Leave Types/Holiday Calendars this
// has no list to prefetch: it's parameterized entirely by which employee the
// admin searches for client-side, so there's nothing meaningful to hydrate
// server-side beyond the permission gate itself.
export default async function LeaveLedgerPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("leave.adjust")) {
    redirect("/dashboard")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Leave Balances" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to manage its employees&apos; leave balances.
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      <SiteHeader title="Leave Balances" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <LeaveLedgerPanel initialCompanyId={companyId} />
      </div>
    </>
  )
}
