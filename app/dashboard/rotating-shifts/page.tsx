import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { RotatingShiftsTable } from "@/components/rotating-shifts-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { rotatingShiftsListQueryOptions } from "@/lib/queries/rotating-shifts"
import { employeeShiftOptionsQueryOptions } from "@/lib/queries/employee-shifts"
import { getCurrentUser } from "@/lib/session"

export default async function RotatingShiftsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("shifts.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Rotating Shifts" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its rotating shifts.
          </p>
        </div>
      </>
    )
  }

  const listParams = { search: params.search, companyId, page, limit: 20 }
  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(rotatingShiftsListQueryOptions(listParams)),
    queryClient.prefetchQuery(employeeShiftOptionsQueryOptions(companyId)),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("shifts.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("shifts.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("shifts.delete")

  return (
    <>
      <SiteHeader title="Rotating Shifts" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <RotatingShiftsTable
            initialSearch={params.search ?? ""}
            initialCompanyId={companyId}
            canCreate={canCreate}
            canEdit={canEdit}
            canDelete={canDelete}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
