"use client"

import * as React from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"

import type { Role } from "@/lib/api"
import { roleEmployeesQueryOptions } from "@/lib/queries/roles"
import { employeesListQueryOptions } from "@/lib/queries/employees"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * Read-only view of who currently holds a role — reached from the roles
 * table's row menu.
 *
 * The Super Admin role is a special case: it's never actually assigned via a
 * CompanyMembership (see role.mongoose.ts / employee.mongoose.ts) — real
 * platform-wide Super Admin access is the separate global
 * `Employee.isSuperAdmin` flag, so a CompanyMembership-by-roleId query for
 * it always correctly returns zero rows, which used to render as a
 * confusing "0 employees, nobody has this role" even when Super Admins
 * plainly exist. For that one role, this queries employees directly via
 * `GET /employees?isSuperAdmin=true` (Super-Admin-actor-only server-side —
 * see employee.service.ts's listEmployees — which is fine here since only a
 * Super Admin can even open this sheet: role.service.ts's getRoleById hides
 * the Super Admin role from every other actor entirely).
 *
 * Every other role is a real CompanyMembership assignment, so that query
 * needs a companyId: a company-scoped role (role.companyId set) is
 * unambiguous — always query that company.
 */
export function RoleEmployeesSheet({
  role,
  onOpenChange,
}: {
  role: Role
  onOpenChange: (open: boolean) => void
}) {
  const [page, setPage] = React.useState(1)
  const storeCompanyId = useCompanyContextStore((state) => state.selectedCompanyId)
  const companyId = role.companyId ?? storeCompanyId ?? undefined

  const membershipQuery = useQuery({
    ...roleEmployeesQueryOptions(role.id, page, companyId),
    // A company-scoped role has a fixed companyId regardless of the
    // switcher, so this never resolves to "no company selected" for that
    // case — only the (now Super-Admin-only) global-role fallback can be
    // undefined, and that case is handled by employeeQuery below instead.
    enabled: !role.isSuperAdmin && companyId !== undefined,
    placeholderData: keepPreviousData,
  })

  const employeeQuery = useQuery({
    ...employeesListQueryOptions({ isSuperAdmin: true, page, limit: 20 }),
    enabled: role.isSuperAdmin,
    placeholderData: keepPreviousData,
  })

  const { data, isPending, isError, error } = role.isSuperAdmin ? employeeQuery : membershipQuery
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1
  const showCompanyPrompt = !role.isSuperAdmin && companyId === undefined

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Employees on &ldquo;{role.name}&rdquo;</DialogTitle>
          <DialogDescription>
            {data
              ? `${data.total} employee(s) ${role.isSuperAdmin ? "have unrestricted Super Admin access" : "assigned to this role"}.`
              : "Loading…"}
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-2 overflow-y-auto px-6 pb-6">
          {showCompanyPrompt && (
            <p className="text-sm text-muted-foreground">
              Select a company from the switcher above to see who holds this role there.
            </p>
          )}
          {!showCompanyPrompt && isPending && (
            <p className="text-sm text-muted-foreground">Loading…</p>
          )}
          {isError && (
            <p className="text-sm text-destructive">
              Failed to load employees: {error instanceof Error ? error.message : "Unknown error"}
            </p>
          )}
          {!isPending && !showCompanyPrompt && data?.items.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {role.isSuperAdmin ? "No employees have Super Admin access." : "No employees are assigned to this role."}
            </p>
          )}
          {role.isSuperAdmin
            ? employeeQuery.data?.items.map((employee) => (
                <div key={employee.id} className="flex items-center gap-3 rounded-lg border p-2">
                  <Avatar>
                    <AvatarImage src={employee.avatarUrl ?? undefined} alt={employee.name} />
                    <AvatarFallback>{employee.name.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="flex flex-1 flex-col">
                    <span className="text-sm font-medium">{employee.name}</span>
                    <span className="text-xs text-muted-foreground">{employee.email}</span>
                  </div>
                </div>
              ))
            : membershipQuery.data?.items.map((membership) => (
                <div key={membership.id} className="flex items-center gap-3 rounded-lg border p-2">
                  <Avatar>
                    <AvatarImage src={membership.employeeAvatarUrl ?? undefined} alt={membership.employeeName} />
                    <AvatarFallback>{membership.employeeName.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="flex flex-1 flex-col">
                    <span className="text-sm font-medium">{membership.employeeName}</span>
                    <span className="text-xs text-muted-foreground">{membership.employeeEmail}</span>
                  </div>
                  {membership.lifecycleStatus !== "active" && (
                    <Badge variant="outline" className="capitalize">
                      {membership.lifecycleStatus}
                    </Badge>
                  )}
                </div>
              ))}
        </div>
        {data && totalPages > 1 && (
          <div className="flex items-center justify-between px-6 pb-6">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
