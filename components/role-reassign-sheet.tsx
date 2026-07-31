"use client"

import * as React from "react"

import type { Role } from "@/lib/api"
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
 * Shown when deleting a role fails because it still has employees assigned
 * (apis/src/modules/role/role.service.ts's deleteRole returns 409 in that
 * case) — picks the role every affected employee should move to, then the
 * caller retries the delete with `reassignToRoleId` set.
 */
export function RoleReassignSheet({
  role,
  otherRoles,
  onOpenChange,
  onConfirm,
  isSubmitting,
}: {
  role: Role
  otherRoles: Role[]
  onOpenChange: (open: boolean) => void
  onConfirm: (targetRoleId: string) => void
  isSubmitting: boolean
}) {
  const [targetRoleId, setTargetRoleId] = React.useState<string | null>(null)

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reassign employees before deleting &ldquo;{role.name}&rdquo;</DialogTitle>
          <DialogDescription>
            This role still has employees assigned. Choose a role to move them to — they&apos;ll be
            reassigned and &ldquo;{role.name}&rdquo; will be deleted in a single step.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-3 overflow-y-auto px-6 pb-6">
          <Select
            value={targetRoleId ?? undefined}
            onValueChange={(value) => setTargetRoleId(value)}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a role" />
            </SelectTrigger>
            <SelectContent>
              {otherRoles.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button
            disabled={!targetRoleId || isSubmitting}
            onClick={() => targetRoleId && onConfirm(targetRoleId)}
          >
            {isSubmitting ? "Reassigning…" : "Reassign & Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
