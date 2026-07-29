"use client"

import * as React from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"

import type { Role } from "@/lib/api"
import { roleUsersQueryOptions } from "@/lib/queries/roles"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/** Read-only view of who's currently on a role — reached from the roles table's row menu. */
export function RoleUsersSheet({
  role,
  onOpenChange,
}: {
  role: Role
  onOpenChange: (open: boolean) => void
}) {
  const [page, setPage] = React.useState(1)

  const { data, isPending, isError, error } = useQuery({
    ...roleUsersQueryOptions(role.id, page),
    placeholderData: keepPreviousData,
  })

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Users on &ldquo;{role.name}&rdquo;</DialogTitle>
          <DialogDescription>
            {data ? `${data.total} user(s) assigned to this role.` : "Loading…"}
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-2 overflow-y-auto px-6 pb-6">
          {isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
          {isError && (
            <p className="text-sm text-destructive">
              Failed to load users: {error instanceof Error ? error.message : "Unknown error"}
            </p>
          )}
          {!isPending && data?.items.length === 0 && (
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
      </DialogContent>
    </Dialog>
  )
}
