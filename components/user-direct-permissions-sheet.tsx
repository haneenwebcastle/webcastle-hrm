"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { User } from "@/lib/api"
import { setUserDirectPermissionsAction } from "@/app/dashboard/users/actions"
import { permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { userKeys } from "@/lib/queries/users"
import { Button } from "@/components/ui/button"
import { DirectPermissionPicker, type DirectEffect } from "@/components/direct-permission-picker"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export function UserDirectPermissionsSheet({
  user,
  onOpenChange,
}: {
  user: User
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const { data: groupedPermissions = [] } = useQuery(permissionsGroupedQueryOptions())
  const [entries, setEntries] = React.useState<Map<string, DirectEffect>>(
    () => new Map(user.directPermissions.map((e) => [e.permissionKey, e.effect]))
  )

  const setDirectPermissionsMutation = useMutation({
    mutationFn: (directPermissions: { permissionKey: string; effect: DirectEffect }[]) =>
      setUserDirectPermissionsAction(user.id, directPermissions),
  })

  const handleSubmit = async () => {
    const directPermissions = Array.from(entries, ([permissionKey, effect]) => ({
      permissionKey,
      effect,
    }))
    const result = await setDirectPermissionsMutation.mutateAsync(directPermissions)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(`Direct permissions updated for ${user.name}`)
    await queryClient.invalidateQueries({ queryKey: userKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Direct permissions — {user.name}</DialogTitle>
          <DialogDescription>
            Overrides this user&apos;s role in both directions: grant something their role
            doesn&apos;t have, or deny something it does. Super Admins bypass this entirely.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          <DirectPermissionPicker groups={groupedPermissions} entries={entries} onChange={setEntries} />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={() => void handleSubmit()} disabled={setDirectPermissionsMutation.isPending}>
            {setDirectPermissionsMutation.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
