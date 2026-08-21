import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { SiteHeader } from "@/components/site-header"
import { AttendanceDevicesPanel } from "@/components/attendance-devices-panel"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import {
  attendanceDevicesQueryOptions,
  unmappedEnrollmentsQueryOptions,
} from "@/lib/queries/attendance-devices"
import { getCurrentUser } from "@/lib/session"

export default async function AttendanceDevicesPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("attendance_devices.view")) {
    redirect("/dashboard")
  }

  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Attendance Devices" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to manage its attendance devices.
          </p>
        </div>
      </>
    )
  }

  // Both lists are prefetched together so the tab strip can show the review
  // queue's count on first paint — a badge that only appears after a
  // client-side fetch is exactly the kind of thing an operator scrolls past.
  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(attendanceDevicesQueryOptions(companyId)),
    queryClient.prefetchQuery(unmappedEnrollmentsQueryOptions(companyId)),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("attendance_devices.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("attendance_devices.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("attendance_devices.delete")
  // Importing punch DATA is gated on attendance.import, not on device
  // management — see the backend's module-registry comment. So an HR user can
  // be allowed to upload punches without being able to re-register hardware.
  const canImport = user.isSuperAdmin || user.permissions.includes("attendance.import")

  return (
    <>
      <SiteHeader title="Attendance Devices" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <AttendanceDevicesPanel
            initialCompanyId={companyId}
            canCreate={canCreate}
            canEdit={canEdit}
            canDelete={canDelete}
            canImport={canImport}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
