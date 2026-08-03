import { redirect } from "next/navigation"

import { EmailTemplatesGrid } from "@/components/email-templates-grid"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

export default async function EmailTemplatesPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("email_templates.view")) {
    redirect("/dashboard")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Email Templates" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to customize its automated emails.
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      <SiteHeader title="Email Templates" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <p className="text-sm text-muted-foreground">
          Customize the automated emails sent for birthdays, work anniversaries, and Employee of the Month
          announcements. Uncustomized types use the built-in default shown below.
        </p>
        <EmailTemplatesGrid companyId={companyId ?? undefined} />
      </div>
    </>
  )
}
