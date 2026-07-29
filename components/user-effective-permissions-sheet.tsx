"use client"

import { useQuery } from "@tanstack/react-query"

import type { User } from "@/lib/api"
import { userEffectivePermissionsQueryOptions } from "@/lib/queries/users"
import { Badge } from "@/components/ui/badge"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

/** Read-only "what can this user actually do right now" view — the same computation apis/src/core/rbac.ts's computeEffectivePermissions produces, fetched fresh (no cache to go stale) each time this sheet opens. */
export function UserEffectivePermissionsSheet({
  user,
  onOpenChange,
}: {
  user: User
  onOpenChange: (open: boolean) => void
}) {
  const { data, isPending, isError, error } = useQuery(userEffectivePermissionsQueryOptions(user.id))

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
          {isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
          {isError && (
            <p className="text-sm text-destructive">
              Failed to load effective permissions:{" "}
              {error instanceof Error ? error.message : "Unknown error"}
            </p>
          )}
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
