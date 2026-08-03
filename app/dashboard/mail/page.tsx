import { redirect } from "next/navigation"

import { MailComposeSection } from "@/components/mail-compose-section"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

export default async function InternalMailPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("internal_mail.create")) {
    redirect("/dashboard")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Internal Mail" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to compose mail for its employees.
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      <SiteHeader title="Internal Mail" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <p className="max-w-3xl text-sm text-muted-foreground">
          Send a one-off message to specific employees, a department, an employee group, or everyone at
          the company. Delivery status per recipient shows up in Email Send Log.
        </p>
        <MailComposeSection initialCompanyId={companyId} />
      </div>
    </>
  )
}
