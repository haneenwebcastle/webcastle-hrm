import { redirect } from "next/navigation"
import { UsersTable } from "@/components/users-table"
import { SiteHeader } from "@/components/site-header"
import { listCompanies, listPermissionsGrouped, listRoles, listUsers } from "@/lib/api"
import { getCurrentUser, getSessionToken } from "@/lib/session"

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string; companyId?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("users.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  // Only a Super Admin's selection here has any effect — user.service.ts's
  // listUsers ignores this entirely for anyone else, so there's no point
  // even sending it (and no risk of a non-superadmin trying to smuggle
  // another company's id through the URL).
  const companyId = user.isSuperAdmin ? params.companyId : undefined

  const token = (await getSessionToken()) ?? ""
  const [users, roles, groupedPermissions, companies] = await Promise.all([
    listUsers(token, { search: params.search, companyId, page, limit: 20 }),
    // Every role, not just the current page's worth — needed to resolve
    // every user row's role name and to populate the assign-role picker.
    listRoles(token, { limit: 100 }),
    listPermissionsGrouped(token),
    user.isSuperAdmin ? listCompanies(token, { limit: 100 }) : Promise.resolve(undefined),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("users.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("users.edit")
  const canAssign = user.isSuperAdmin || user.permissions.includes("users.assign")
  const canManageDirect = user.isSuperAdmin || user.permissions.includes("users.manage")
  const canDelete = user.isSuperAdmin || user.permissions.includes("users.delete")

  return (
    <>
      <SiteHeader title="Users" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <UsersTable
          initialData={users}
          initialSearch={params.search ?? ""}
          roles={roles.items}
          groupedPermissions={groupedPermissions}
          companies={companies?.items}
          currentUserId={user.id}
          isSuperAdmin={user.isSuperAdmin}
          canCreate={canCreate}
          canEdit={canEdit}
          canAssign={canAssign}
          canManageDirect={canManageDirect}
          canDelete={canDelete}
        />
      </div>
    </>
  )
}
