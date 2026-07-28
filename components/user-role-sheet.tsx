"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { Role, User } from "@/lib/api"
import { assignUserRoleAction } from "@/app/dashboard/users/actions"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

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
  const router = useRouter()
  const [roleId, setRoleId] = React.useState<string | null>(user.roleId)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleSubmit = async () => {
    setIsSubmitting(true)
    const result = await assignUserRoleAction(user.id, roleId)
    setIsSubmitting(false)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(`Role updated for ${user.name}`)
    router.refresh()
    onOpenChange(false)
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Assign role — {user.name}</SheetTitle>
          <SheetDescription>
            Assigning the Super Admin role grants unrestricted access to every module.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-6">
          <Select
            value={roleId ?? "none"}
            onValueChange={(value) => setRoleId(value === "none" ? null : value)}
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
        <SheetFooter>
          <Button onClick={() => void handleSubmit()} disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
