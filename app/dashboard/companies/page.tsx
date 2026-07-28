import { redirect } from "next/navigation"
import { CompaniesTable } from "@/components/companies-table"
import { SiteHeader } from "@/components/site-header"
import { listCompanies } from "@/lib/api"
import { getCurrentUser, getSessionToken } from "@/lib/session"

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; isActive?: string; page?: string }>
}) {
  // The actual access-control enforcement point for this specific page —
  // independent of whether the sidebar nav link is hidden for non-superadmins,
  // and independent of app/dashboard/layout.tsx only checking "signed in."
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const isActive = params.isActive === "false" ? false : undefined

  const token = await getSessionToken()
  const companies = await listCompanies(token ?? "", {
    search: params.search,
    isActive,
    page,
    limit: 20,
  })

  return (
    <>
      <SiteHeader title="Companies" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <CompaniesTable
          initialData={companies}
          initialSearch={params.search ?? ""}
          initialShowInactive={params.isActive === "false"}
        />
      </div>
    </>
  )
}
