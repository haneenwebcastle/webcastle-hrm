"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Role, CompanyMembershipWithEmployee } from "@/lib/api"
import { assignMembershipRoleAction } from "@/app/dashboard/employees/actions"
import { membershipKeys } from "@/lib/queries/company-memberships"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * Assigns/clears a membership's role — membership-scoped now (see
 * apis/src/modules/company-membership/company-membership.service.ts's
 * assignMembershipRole), not employee-scoped: the same person can hold a
 * different role at each company they belong to. Role-assignability
 * (a company-scoped role can only go to a membership at that same company)
 * is enforced server-side, so this sheet just surfaces whatever 403 comes
 * back rather than duplicating that logic client-side.
 */
export function EmployeeRoleSheet({
  membership,
  roles,
  onOpenChange,
}: {
  membership: CompanyMembershipWithEmployee
  roles: Role[]
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [roleId, setRoleId] = React.useState<string | null>(membership.roleId)

  const assignMutation = useMutation({
    mutationFn: (newRoleId: string | null) =>
      assignMembershipRoleAction(membership.id, newRoleId, membership.companyId),
  })

  const handleSubmit = async () => {
    const result = await assignMutation.mutateAsync(roleId)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(`Role updated for ${membership.employeeName}`)
    await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign role — {membership.employeeName}</DialogTitle>
          <DialogDescription>
            Assigning the Super Admin role grants unrestricted access to every module.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-3 overflow-y-auto px-6 pb-6">
          <Select
            value={roleId ?? "none"}
            onValueChange={(value) => setRoleId(value === "none" ? null : value)}
            // See components/employee-company-sheet.tsx's comment on this
            // same prop — without it, a membership that already has a role
            // assigned would show the raw roleId in the trigger until the
            // dropdown was opened once.
            items={[
              { label: "No role", value: "none" },
              ...roles.map((role) => ({ label: role.name, value: role.id })),
            ]}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No role</SelectItem>
              {roles.map((role) => (
                <SelectItem key={role.id} value={role.id}>
                  {role.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={() => void handleSubmit()} disabled={assignMutation.isPending}>
            {assignMutation.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
