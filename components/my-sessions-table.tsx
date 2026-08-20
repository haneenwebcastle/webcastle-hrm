"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { LaptopIcon } from "lucide-react"

import type { SessionSummary } from "@/lib/api"
import { revokeAllOtherSessionsAction, revokeSessionAction } from "@/app/dashboard/my-sessions/actions"
import { mySessionKeys, mySessionsListQueryOptions } from "@/lib/queries/my-sessions"
import { useConfirm } from "@/components/providers/confirm-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"

function formatDateTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString()
}

/**
 * Self-service "logged-in devices" list — GET /sessions only ever returns
 * the calling employee's own sessions (see
 * apis/src/modules/session/session.service.ts's listMySessions), so unlike
 * every other *-table.tsx in this codebase there's no companyId scoping, no
 * pagination (a person realistically has a handful of active sessions, not
 * pages of them), and no create/edit — just view + revoke.
 */
export function MySessionsTable() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()

  const { data, isPending, isFetching, isError, error } = useQuery(mySessionsListQueryOptions())

  const invalidate = () => queryClient.invalidateQueries({ queryKey: mySessionKeys.all })

  const revokeMutation = useMutation({
    mutationFn: (id: string) => revokeSessionAction(id),
  })
  const revokeAllMutation = useMutation({
    mutationFn: () => revokeAllOtherSessionsAction(),
  })

  const handleRevoke = React.useCallback(
    async (session: SessionSummary) => {
      const confirmed = await confirm({
        title: "Log out this device?",
        description: session.userAgent
          ? `This ends the session on "${session.userAgent}". It will need to sign in again there.`
          : "This ends that session immediately. It will need to sign in again there.",
        confirmLabel: "Log out",
        variant: "destructive",
      })
      if (!confirmed) return

      const result = await revokeMutation.mutateAsync(session.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Session logged out")
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [revokeMutation]
  )

  const handleRevokeAllOthers = React.useCallback(async () => {
    const confirmed = await confirm({
      title: "Log out all other devices?",
      description:
        "Every other active session for your account will be ended immediately. This device stays signed in.",
      confirmLabel: "Log out other devices",
      variant: "destructive",
    })
    if (!confirmed) return

    const result = await revokeAllMutation.mutateAsync()
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(
      result.revokedCount > 0
        ? `Logged out ${result.revokedCount} other session${result.revokedCount === 1 ? "" : "s"}`
        : "No other sessions to log out"
    )
    await invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revokeAllMutation])

  const columns = React.useMemo<ColumnDef<SessionSummary>[]>(
    () => [
      {
        id: "device",
        header: "Device",
        cell: ({ row }) => (
          // `max-w-xs` and the `title` tooltip were on the TableCell before
          // this became a ColumnDef — a raw user-agent string is long enough to
          // need both, and moving them onto the cell content keeps them
          // wherever the primitive renders it.
          <div
            className="flex max-w-xs items-center gap-2"
            title={row.original.userAgent ?? undefined}
          >
            <LaptopIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{row.original.userAgent ?? "Unknown device"}</span>
            {row.original.isCurrent && (
              <Badge variant="outline" className="shrink-0">
                This device
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: "ipAddress",
        header: "IP Address",
        cell: ({ row }) => row.original.ipAddress ?? "—",
      },
      {
        id: "createdAt",
        header: "Created",
        cell: ({ row }) => formatDateTime(row.original.createdAt),
      },
      {
        id: "lastUsedAt",
        header: "Last Used",
        cell: ({ row }) => formatDateTime(row.original.lastUsedAt),
      },
      {
        // Header-less on purpose — it was the trailing `<TableHead className="w-px" />`
        // before this became a ColumnDef. `meta.headerClassName` carries that
        // `w-px` across, so auto table layout still collapses this column to its
        // content width instead of giving it an equal share of the table.
        id: "actions",
        meta: { headerClassName: "w-px" },
        cell: ({ row }) =>
          row.original.isCurrent ? null : (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              disabled={revokeMutation.isPending}
              onClick={() => void handleRevoke(row.original)}
            >
              Log out
            </Button>
          ),
      },
    ],
    [handleRevoke, revokeMutation.isPending]
  )

  const sessions = data ?? []
  const table = useReactTable({
    data: sessions,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (session) => session.id,
  })

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load sessions: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const hasOtherSessions = sessions.some((session) => !session.isCurrent)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Devices and browsers currently signed in to your account.
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={!hasOtherSessions || revokeAllMutation.isPending}
          onClick={() => void handleRevokeAllOthers()}
        >
          Log out all other devices
        </Button>
      </div>

      {/* No TablePagination: GET /sessions returns every active session in one
          unpaginated array (see the doc comment above). */}
      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No active sessions found."
        mobileCard={{
          // The device cell already stacks the icon, the user-agent string and
          // the "This device" badge, so it is the whole card headline.
          title: "device",
          // Not a dropdown — the per-row action here is a bare "Log out"
          // button, and it renders as nothing at all on the current session's
          // card (that row has no revoke action). It still belongs pinned
          // top-right where every other card's action lives.
          actions: "actions",
        }}
      />
    </div>
  )
}
