"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { GroupedPermissions, User } from "@/lib/api"
import { setUserDirectPermissionsAction } from "@/app/dashboard/users/actions"
import { Button } from "@/components/ui/button"
import { DirectPermissionPicker, type DirectEffect } from "@/components/direct-permission-picker"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

export function UserDirectPermissionsSheet({
  user,
  groupedPermissions,
  onOpenChange,
}: {
  user: User
  groupedPermissions: GroupedPermissions[]
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const [entries, setEntries] = React.useState<Map<string, DirectEffect>>(
    () => new Map(user.directPermissions.map((e) => [e.permissionKey, e.effect]))
  )
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleSubmit = async () => {
    setIsSubmitting(true)
    const directPermissions = Array.from(entries, ([permissionKey, effect]) => ({
      permissionKey,
      effect,
    }))
    const result = await setUserDirectPermissionsAction(user.id, directPermissions)
    setIsSubmitting(false)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(`Direct permissions updated for ${user.name}`)
    router.refresh()
    onOpenChange(false)
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Direct permissions — {user.name}</SheetTitle>
          <SheetDescription>
            Overrides this user&apos;s role in both directions: grant something their role
            doesn&apos;t have, or deny something it does. Super Admins bypass this entirely.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6">
          <DirectPermissionPicker groups={groupedPermissions} entries={entries} onChange={setEntries} />
        </div>
        <SheetFooter>
          <Button onClick={() => void handleSubmit()} disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
