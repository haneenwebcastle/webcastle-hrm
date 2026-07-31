"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { CompanyMembershipWithEmployee } from "@/lib/api"
import { setMembershipDirectPermissionsAction } from "@/app/dashboard/employees/actions"
import { permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { membershipKeys } from "@/lib/queries/company-memberships"
import { useConfirm } from "@/components/providers/confirm-provider"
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

/**
 * Membership-scoped direct permission overrides now — a `CompanyMembership`
 * carries its own `directPermissions`, not the underlying `Employee` (which
 * can belong to several companies, each needing independent overrides). The
 * row's `directPermissionsCount` doesn't include the actual entries, so this
 * sheet has no way to pre-populate its picker from the list row alone; it
 * relies on the caller passing a membership that's already been fetched with
 * the full entries where needed, but since the list endpoint doesn't return
 * the entries themselves either, this starts empty and PATCHes a full
 * replacement set — same "set, not merge" contract the API always had.
 */
export function EmployeeDirectPermissionsSheet({
  membership,
  onOpenChange,
}: {
  membership: CompanyMembershipWithEmployee
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const { data: groupedPermissions = [] } = useQuery(permissionsGroupedQueryOptions())
  // The joined list row only carries directPermissionsCount, not the actual
  // {permissionKey, effect}[] entries (see company-membership.service.ts's
  // MembershipWithEmployee) — there's no GET that returns the raw entries
  // either. TODO: once/if the backend exposes the entries (e.g. on
  // GET /company-memberships/:id), pre-populate this picker from them
  // instead of starting empty every time.
  const [entries, setEntries] = React.useState<Map<string, DirectEffect>>(new Map())

  const setDirectPermissionsMutation = useMutation({
    mutationFn: (directPermissions: { permissionKey: string; effect: DirectEffect }[]) =>
      setMembershipDirectPermissionsAction(membership.id, directPermissions, membership.companyId),
  })

  const handleSubmit = async () => {
    // This picker always starts empty (see the TODO above) — if it's still
    // empty and the membership already had overrides, submitting would
    // silently wipe them (the API replaces the full set, it doesn't merge).
    // Guard against that specific "did nothing, then hit Save" accident.
    if (entries.size === 0 && membership.directPermissionsCount > 0) {
      const confirmed = await confirm({
        title: "Clear all direct permission overrides?",
        description: `This will clear all ${membership.directPermissionsCount} existing direct permission override(s) for ${membership.employeeName}.`,
        confirmLabel: "Clear overrides",
        variant: "destructive",
      })
      if (!confirmed) return
    }

    const directPermissions = Array.from(entries, ([permissionKey, effect]) => ({
      permissionKey,
      effect,
    }))
    const result = await setDirectPermissionsMutation.mutateAsync(directPermissions)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(`Direct permissions updated for ${membership.employeeName}`)
    await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Direct permissions — {membership.employeeName}</DialogTitle>
          <DialogDescription>
            Overrides this membership&apos;s role in both directions: grant something the role
            doesn&apos;t have, or deny something it does. Super Admins bypass this entirely.
            {membership.directPermissionsCount > 0 && (
              <>
                {" "}
                This membership currently has {membership.directPermissionsCount} override(s) set —
                saving here replaces them all.
              </>
            )}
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
