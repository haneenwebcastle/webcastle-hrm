"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { deleteMembershipAction } from "@/app/dashboard/employees/actions"
import { useConfirm } from "@/components/providers/confirm-provider"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { membershipKeys, membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * Repurposed from "reassign this employee's single company" (moot now — an
 * employee can belong to several) into "which companies does this employee
 * belong to." Lists every membership for one employee across every
 * company, via `GET /company-memberships?employeeId=...` with no
 * `companyId` — the explicit Super-Admin-only cross-company lookup mode
 * documented on company-membership.service.ts's listMembershipsForCompany
 * (`crossCompanyEmployeeLookup`). Only ever rendered for a Super Admin (see
 * employees-table.tsx), matching that backend restriction.
 *
 * TODO: this is the simplified version called out as acceptable in this
 * feature's scope — read-only list + remove + a button that hands off to
 * the existing "add existing employee" invite flow (which already asks for
 * a target company), rather than a fully polished add/remove-in-place
 * management UI.
 */
export function EmployeeCompanySheet({
  employeeId,
  employeeName,
  onOpenChange,
  onAddToCompany,
}: {
  employeeId: string
  employeeName: string
  onOpenChange: (open: boolean) => void
  onAddToCompany: () => void
}) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const { data, isPending, isError, error } = useQuery(
    membershipsListQueryOptions({ employeeId, limit: 100 })
  )
  const { data: companiesData } = useQuery(companiesListQueryOptions({ limit: 100 }))
  const companyById = new Map((companiesData?.items ?? []).map((c) => [c.id, c.name]))

  const removeMutation = useMutation({
    mutationFn: (params: { id: string; companyId: string }) =>
      deleteMembershipAction(params.id, params.companyId),
  })

  const handleRemove = async (membershipId: string, companyId: string, companyName: string) => {
    const confirmed = await confirm({
      title: `Remove ${employeeName} from ${companyName}?`,
      description: "This can't be undone.",
      confirmLabel: "Remove",
      variant: "destructive",
    })
    if (!confirmed) return
    const result = await removeMutation.mutateAsync({ id: membershipId, companyId })
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`${employeeName} removed from ${companyName}`)
    await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Companies — {employeeName}</DialogTitle>
          <DialogDescription>
            Every company this employee currently has a membership at. Super Admin only.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-2 overflow-y-auto px-6 pb-6">
          {isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
          {isError && (
            <p className="text-sm text-destructive">
              Failed to load memberships: {error instanceof Error ? error.message : "Unknown error"}
            </p>
          )}
          {data?.items.length === 0 && (
            <p className="text-sm text-muted-foreground">No company memberships found.</p>
          )}
          {data?.items.map((membership) => {
            const companyName = companyById.get(membership.companyId) ?? membership.companyId
            return (
              <div
                key={membership.id}
                className="flex items-center justify-between gap-2 rounded-md border px-3 py-2"
              >
                <div className="flex flex-col">
                  <span className="text-sm font-medium">{companyName}</span>
                  <span className="text-xs text-muted-foreground">
                    {membership.roleName ?? "No role"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      membership.lifecycleStatus === "active"
                        ? "default"
                        : membership.lifecycleStatus === "inactive"
                          ? "secondary"
                          : "destructive"
                    }
                  >
                    {membership.lifecycleStatus}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    disabled={removeMutation.isPending}
                    onClick={() => void handleRemove(membership.id, membership.companyId, companyName)}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={onAddToCompany}>Add to another company</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
