import Link from "next/link"
import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { notFound, redirect } from "next/navigation"
import { ChevronLeftIcon } from "lucide-react"

import { EmployeeDetailTabs } from "@/components/employee-detail-tabs"
import { SiteHeader } from "@/components/site-header"
import { Button } from "@/components/ui/button"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { getCurrentUser } from "@/lib/session"
import { rolesListQueryOptions } from "@/lib/queries/roles"
import { attendanceCalendarQueryOptions, attendanceMonthlySummaryQueryOptions, currentYearMonth } from "@/lib/queries/attendance"
import { leaveBalancesQueryOptions, leaveTransactionsListQueryOptions } from "@/lib/queries/leave-ledger"
import { leaveApplicationsListQueryOptions } from "@/lib/queries/leave-applications"
import { leaveTypeOptionsQueryOptions } from "@/lib/queries/leave-types"
import { getCompanyMembershipQuery } from "@/app/dashboard/employees/actions"

export default async function EmployeeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("employees.view")) {
    redirect("/dashboard")
  }

  // Same cookie-derived company-scoping convention as the list page — see
  // its comment for why this is a cookie, not a URL param. Critically, this
  // is also the exact value `useActiveCompanyId` resolves to on the client
  // once the store hydrates (undefined for a non-Super-Admin, the selected
  // company for a Super Admin), so every prefetched query key below matches
  // what the client will ask for. Using `membership.companyId` here instead
  // would produce a different key for a non-Super-Admin and silently waste
  // the entire prefetch.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  const queryClient = getQueryClient()

  let membership
  try {
    membership = await getCompanyMembershipQuery(id, companyId)
  } catch {
    notFound()
  }

  const yearMonth = currentYearMonth()

  const canEdit = user.isSuperAdmin || user.permissions.includes("employees.edit")
  const canAssign = user.isSuperAdmin || user.permissions.includes("employees.assign")
  const canManageDirect = user.isSuperAdmin || user.permissions.includes("employees.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("employees.delete")
  const canViewDocuments = user.isSuperAdmin || user.permissions.includes("documents.view")
  const canUploadDocuments = user.isSuperAdmin || user.permissions.includes("documents.create")
  const canDeleteDocuments = user.isSuperAdmin || user.permissions.includes("documents.delete")
  const canManageShifts = user.isSuperAdmin || user.permissions.includes("shifts.assign")
  const canViewSalary = user.isSuperAdmin || user.permissions.includes("salary_structures.view")
  const canManageSalary = user.isSuperAdmin || user.permissions.includes("salary_structures.assign")
  // Cross-employee attendance lookup — see the attendance.view_all split
  // (attendance.controller.ts) introduced specifically so "Employee
  // Attendance" can be hidden from the sidebar without also blocking this
  // tab, which is the same underlying lookup surfaced per-employee instead.
  const canViewAttendance = user.isSuperAdmin || user.permissions.includes("attendance.view_all")
  const canOverrideAttendance = user.isSuperAdmin || user.permissions.includes("attendance.edit")
  const canAdjustLeave = user.isSuperAdmin || user.permissions.includes("leave.adjust")

  // Every tab's data, fetched here in one parallel wave rather than left for
  // the client to request after the user clicks a tab.
  //
  // This is the single biggest thing making the Attendance and Leave tabs
  // feel slow, and it isn't obvious from the client code: each of those
  // `useQuery` calls uses a Next.js Server Action as its `queryFn`, and Next
  // funnels *all* client-invoked Server Actions through one global queue —
  // they execute strictly one after another, never concurrently, no matter
  // how they're declared. So the Leave tab alone was 4 serialized
  // browser→Next→Express round trips (8 network legs) starting only on
  // click. Prefetching server-side sidesteps the queue entirely: these run
  // concurrently here, ship down inside the HydrationBoundary, and the tabs
  // render from cache with no request at all.
  //
  // Roles are in this wave too — they're only needed by sheets that open on
  // click, so they must not sit on the critical path ahead of the render.
  // Same key the Employees list page prefetches, so arriving via "View
  // Details" is a cache hit rather than a refetch.
  await Promise.all([
    queryClient.prefetchQuery(rolesListQueryOptions({ limit: 100, companyId })),
    queryClient.prefetchQuery(leaveTypeOptionsQueryOptions(companyId)),
    queryClient.prefetchQuery(leaveBalancesQueryOptions({ membershipId: id, companyId })),
    queryClient.prefetchQuery(leaveTransactionsListQueryOptions({ membershipId: id, companyId, page: 1, limit: 10 })),
    queryClient.prefetchQuery(leaveApplicationsListQueryOptions({ membershipId: id, companyId, page: 1, limit: 10 })),
    ...(canViewAttendance
      ? [
          queryClient.prefetchQuery(
            attendanceMonthlySummaryQueryOptions({ companyId, membershipId: id, yearMonth })
          ),
          queryClient.prefetchQuery(attendanceCalendarQueryOptions({ companyId, membershipId: id, yearMonth })),
        ]
      : []),
  ])

  const rolesData = queryClient.getQueryData(rolesListQueryOptions({ limit: 100, companyId }).queryKey)
  const roles = rolesData?.items ?? []

  return (
    <>
      <SiteHeader title={membership.employeeName} />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <Button variant="ghost" size="sm" className="w-fit" render={<Link href="/dashboard/employees" />}>
          <ChevronLeftIcon data-icon="inline-start" />
          Back to Employees
        </Button>
        <HydrationBoundary state={dehydrate(queryClient)}>
          <EmployeeDetailTabs
            membership={membership}
            roles={roles}
            companyId={companyId}
            isSuperAdmin={user.isSuperAdmin}
            currentEmployeeId={user.id}
            canEdit={canEdit}
            canAssign={canAssign}
            canManageDirect={canManageDirect}
            canDelete={canDelete}
            canViewDocuments={canViewDocuments}
            canUploadDocuments={canUploadDocuments}
            canDeleteDocuments={canDeleteDocuments}
            canManageShifts={canManageShifts}
            canViewSalary={canViewSalary}
            canManageSalary={canManageSalary}
            canViewAttendance={canViewAttendance}
            canOverrideAttendance={canOverrideAttendance}
            canAdjustLeave={canAdjustLeave}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
