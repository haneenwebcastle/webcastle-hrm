import { redirect } from "next/navigation"

import { JobRunsTable } from "@/components/job-runs-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getCurrentUser } from "@/lib/session"

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("jobs.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1

  // Unlike audit-log (always per-tenant), job-run.service.ts explicitly lets
  // a Super Admin view all job runs unscoped — including platform-level rows
  // with no companyId — so we don't block on a missing company selection
  // here. If a Super Admin *has* picked a company via the switcher, pass it
  // through to scope the view to that tenant.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  return (
    <>
      <SiteHeader title="Background Jobs" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <JobRunsTable initialPage={page} companyId={companyId ?? undefined} />
      </div>
    </>
  )
}
