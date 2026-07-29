"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Role, User } from "@/lib/api"
import { assignUserRoleAction } from "@/app/dashboard/users/actions"
import { userKeys } from "@/lib/queries/users"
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
 * Assigns/clears a user's role. Self-demotion and last-Super-Admin
 * protections are enforced server-side (user.service.ts's setUserRole) —
 * this sheet just surfaces whatever 403 message comes back rather than
 * trying to duplicate that logic client-side.
 */
export function UserRoleSheet({
  user,
  roles,
  onOpenChange,
}: {
  user: User
  roles: Role[]
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [roleId, setRoleId] = React.useState<string | null>(user.roleId)

  const assignMutation = useMutation({
    mutationFn: (newRoleId: string | null) => assignUserRoleAction(user.id, newRoleId),
  })

  const handleSubmit = async () => {
    const result = await assignMutation.mutateAsync(roleId)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(`Role updated for ${user.name}`)
    await queryClient.invalidateQueries({ queryKey: userKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign role — {user.name}</DialogTitle>
          <DialogDescription>
            Assigning the Super Admin role grants unrestricted access to every module.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-3 overflow-y-auto px-6 pb-6">
          <Select
            value={roleId ?? "none"}
            onValueChange={(value) => setRoleId(value === "none" ? null : value)}
            // See components/user-company-sheet.tsx's comment on this same
            // prop — without it, a user who already has a role assigned
            // would show the raw roleId in the trigger until the dropdown
            // was opened once.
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
