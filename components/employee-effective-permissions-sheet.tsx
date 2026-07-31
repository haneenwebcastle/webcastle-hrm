"use client"

import type { CompanyMembershipWithEmployee, Role } from "@/lib/api"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * "What can this membership actually do right now" — approximated
 * client-side from data already on the page, not fetched fresh.
 *
 * TODO: apis/src/modules/employee's GET /employees/:id/effective-permissions
 * was removed along with the rest of the employee-scoped RBAC endpoints (see
 * employee.routes.ts's comment) and there's no CompanyMembership-scoped
 * replacement yet (no GET /company-memberships/:id/effective-permissions).
 * Until one exists, this sheet resolves the role's `permissionKeys` (from
 * the roles list already fetched on this page) and layers the membership's
 * direct-permission grants/denies on top, mirroring
 * apis/src/core/rbac.ts's resolvePermission priority (direct deny > direct
 * grant > role) — but it can only do this for permission keys it already
 * knows the *effect* of. The list endpoint only returns
 * `directPermissionsCount`, not the actual entries (see
 * employee-direct-permissions-sheet.tsx's same TODO), so the "direct
 * overrides" layer below is necessarily empty here too — this view is
 * really just "role permissions, plus a note that N override(s) exist
 * somewhere." A real endpoint (or the list endpoint returning the entries)
 * would let this show a fully resolved set instead.
 */
export function EmployeeEffectivePermissionsSheet({
  membership,
  roles,
  onOpenChange,
}: {
  membership: CompanyMembershipWithEmployee
  roles: Role[]
  onOpenChange: (open: boolean) => void
}) {
  const role = membership.roleId ? roles.find((r) => r.id === membership.roleId) : null
  const isSuperAdmin = role?.isSuperAdmin === true

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Effective permissions — {membership.employeeName}</DialogTitle>
          <DialogDescription>
            {role ? `Via role: ${role.name}` : "No role assigned"}
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-3 overflow-y-auto px-6 pb-6">
          {isSuperAdmin && <Badge>Super Admin — unrestricted access to every module</Badge>}
          {!isSuperAdmin && (
            <>
              {!role || role.permissionKeys.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  This membership has no role-granted permissions.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {role.permissionKeys.map((key) => (
                    <Badge key={key} variant="outline">
                      {key}
                    </Badge>
                  ))}
                </div>
              )}
              {membership.directPermissionsCount > 0 && (
                <p className="text-sm text-muted-foreground">
                  Plus {membership.directPermissionsCount} direct override(s) at this company —
                  see &quot;Direct permissions&quot; for details; this view can&apos;t show which
                  keys they affect yet (the list endpoint only returns a count, not the entries).
                </p>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
