"use client"

import * as React from "react"
import { toast } from "sonner"

import type { PaginatedUsers, Role } from "@/lib/api"
import { getRoleUsersAction } from "@/app/dashboard/roles/actions"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

/** Read-only view of who's currently on a role — reached from the roles table's row menu. */
export function RoleUsersSheet({
  role,
  onOpenChange,
}: {
  role: Role
  onOpenChange: (open: boolean) => void
}) {
  const [data, setData] = React.useState<PaginatedUsers | null>(null)
  const [page, setPage] = React.useState(1)
  const [isLoading, setIsLoading] = React.useState(true)

  React.useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    void getRoleUsersAction(role.id, page).then((result) => {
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
  }, [role.id, page])

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Users on &ldquo;{role.name}&rdquo;</SheetTitle>
          <SheetDescription>
            {data ? `${data.total} user(s) assigned to this role.` : "Loading…"}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-6">
          {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!isLoading && data?.items.length === 0 && (
            <p className="text-sm text-muted-foreground">No users are assigned to this role.</p>
          )}
          {data?.items.map((user) => (
            <div key={user.id} className="flex items-center gap-3 rounded-lg border p-2">
              <Avatar>
                <AvatarImage src={user.avatarUrl ?? undefined} alt={user.name} />
                <AvatarFallback>{user.name.slice(0, 1).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex flex-col">
                <span className="text-sm font-medium">{user.name}</span>
                <span className="text-xs text-muted-foreground">{user.email}</span>
              </div>
            </div>
          ))}
        </div>
        {data && totalPages > 1 && (
          <div className="flex items-center justify-between px-6 pb-6">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
