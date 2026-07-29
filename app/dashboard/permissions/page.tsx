import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { PermissionsView } from "@/components/permissions-view"
import { SiteHeader } from "@/components/site-header"
import { getQueryClient } from "@/lib/query-client"
import { modulesQueryOptions, permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { getCurrentUser } from "@/lib/session"

export default async function PermissionsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("permissions.view")) {
    redirect("/dashboard")
  }

  const queryClient = getQueryClient()
  await Promise.all([
    queryClient.prefetchQuery(permissionsGroupedQueryOptions()),
    queryClient.prefetchQuery(modulesQueryOptions()),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("permissions.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("permissions.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("permissions.delete")

  return (
    <>
      <SiteHeader title="Permissions" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <PermissionsView canCreate={canCreate} canEdit={canEdit} canDelete={canDelete} />
        </HydrationBoundary>
      </div>
    </>
  )
}
