import { redirect } from "next/navigation"

import { EmployeeOfMonthHistory } from "@/components/employee-of-month-history"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

export default async function EmployeeOfMonthPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("employee_of_month.view")) {
    redirect("/dashboard")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Employee of the Month" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and publish its Employee of the Month awards.
          </p>
        </div>
      </>
    )
  }

  const canPublish = user.isSuperAdmin || user.permissions.includes("employee_of_month.create")

  return (
    <>
      <SiteHeader title="Employee of the Month" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <EmployeeOfMonthHistory initialCompanyId={companyId} canPublish={canPublish} />
      </div>
    </>
  )
}
