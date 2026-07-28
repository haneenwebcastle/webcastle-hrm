import { redirect } from "next/navigation"
import { RolesTable } from "@/components/roles-table"
import { SiteHeader } from "@/components/site-header"
import { listPermissionsGrouped, listRoles } from "@/lib/api"
import { getCurrentUser, getSessionToken } from "@/lib/session"

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  // Page-specific authorization on top of layout.tsx's "signed in" check —
  // same pattern as app/dashboard/companies/page.tsx.
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("roles.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1

  const token = (await getSessionToken()) ?? ""
  const [roles, groupedPermissions] = await Promise.all([
    listRoles(token, { search: params.search, page, limit: 20 }),
    listPermissionsGrouped(token),
  ])

  const canManage =
    user.isSuperAdmin ||
    user.permissions.includes("roles.create") ||
    user.permissions.includes("roles.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("roles.delete")

  return (
    <>
      <SiteHeader title="Roles" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <RolesTable
          initialData={roles}
          initialSearch={params.search ?? ""}
          groupedPermissions={groupedPermissions}
          canManage={canManage}
          canDelete={canDelete}
        />
      </div>
    </>
  )
}
