import { redirect } from "next/navigation"
import { PermissionsView } from "@/components/permissions-view"
import { SiteHeader } from "@/components/site-header"
import { listModules, listPermissionsGrouped } from "@/lib/api"
import { getCurrentUser, getSessionToken } from "@/lib/session"

export default async function PermissionsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("permissions.view")) {
    redirect("/dashboard")
  }

  const token = (await getSessionToken()) ?? ""
  const [groups, modules] = await Promise.all([
    listPermissionsGrouped(token),
    listModules(token),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("permissions.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("permissions.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("permissions.delete")

  return (
    <>
      <SiteHeader title="Permissions" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <PermissionsView
          groups={groups}
          modules={modules}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      </div>
    </>
  )
}
