"use client"

import * as React from "react"
import { toast } from "sonner"

import type { EffectivePermissions, User } from "@/lib/api"
import { getUserEffectivePermissionsAction } from "@/app/dashboard/users/actions"
import { Badge } from "@/components/ui/badge"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

/** Read-only "what can this user actually do right now" view — the same computation apis/src/core/rbac.ts's computeEffectivePermissions produces, fetched fresh (no cache to go stale). */
export function UserEffectivePermissionsSheet({
  user,
  onOpenChange,
}: {
  user: User
  onOpenChange: (open: boolean) => void
}) {
  const [data, setData] = React.useState<EffectivePermissions | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)

  React.useEffect(() => {
    let cancelled = false
    void getUserEffectivePermissionsAction(user.id).then((result) => {
      if (cancelled) return
      setIsLoading(false)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      setData(result.data)
    })
    return () => {
      cancelled = true
    }
  }, [user.id])

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Effective permissions — {user.name}</SheetTitle>
          <SheetDescription>
            {data?.role ? `Via role: ${data.role.name}` : "No role assigned"}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-6">
          {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {data?.isSuperAdmin && (
            <Badge>Super Admin — unrestricted access to every module</Badge>
          )}
          {data && !data.isSuperAdmin && (
            <>
              {data.permissions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  This user has no effective permissions.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {data.permissions.map((key) => (
                    <Badge key={key} variant="outline">
                      {key}
                    </Badge>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
