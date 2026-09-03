"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table"

import type { AttendanceDevice, DeviceSyncRun } from "@/lib/api"
import { deviceSyncRunsQueryOptions } from "@/lib/queries/attendance-devices"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Badge } from "@/components/ui/badge"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { TablePagination } from "@/components/ui/table-pagination"
import { formatDateTime } from "@/lib/format-date"

/**
 * Per-batch import history.
 *
 * The counts are the point, not the status. "412 received, 400 imported, 12
 * already had" is a healthy re-send; "412 received, 412 need mapping" means
 * somebody re-enrolled every finger on the machine and nobody told HR. Both are
 * `completed`, so a status badge alone tells an operator nothing useful.
 */
const DIRECTION_LABELS: Record<DeviceSyncRun["direction"], string> = {
  file: "File upload",
  push: "Device push",
  pull: "Agent pull",
}

export function DeviceSyncRunsTable({
  initialCompanyId,
  devices,
}: {
  initialCompanyId?: string
  devices: AttendanceDevice[]
}) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const [page, setPage] = React.useState(1)

  const { data, isPending, isFetching, isError, error } = useQuery(
    deviceSyncRunsQueryOptions({ companyId, page, limit: 20 })
  )

  const deviceName = React.useCallback(
    (deviceId: string | null) =>
      deviceId ? (devices.find((d) => d.id === deviceId)?.name ?? "Unknown device") : "—",
    [devices]
  )

  const columns = React.useMemo<ColumnDef<DeviceSyncRun>[]>(
    () => [
      {
        id: "when",
        header: "When",
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <span className="font-medium">{formatDateTime(row.original.startedAt)}</span>
            <span className="text-xs text-muted-foreground">{deviceName(row.original.deviceId)}</span>
          </div>
        ),
      },
      {
        id: "direction",
        header: "Source",
        cell: ({ row }) => (
          <Badge variant="outline">{DIRECTION_LABELS[row.original.direction]}</Badge>
        ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const status = row.original.status
          return (
            <Badge
              variant={
                status === "failed" ? "destructive" : status === "running" ? "secondary" : "default"
              }
            >
              {status}
            </Badge>
          )
        },
      },
      {
        id: "receivedCount",
        header: "Read",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.receivedCount}</div>,
      },
      {
        id: "acceptedCount",
        header: "Imported",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.acceptedCount}</div>,
      },
      {
        id: "duplicateCount",
        header: "Already had",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.duplicateCount}</div>,
      },
      {
        id: "unmappedCount",
        header: "Need mapping",
        meta: { align: "right" },
        cell: ({ row }) => (
          <div className="text-right tabular-nums">
            {row.original.unmappedCount > 0 ? (
              <Badge variant="destructive">{row.original.unmappedCount}</Badge>
            ) : (
              0
            )}
          </div>
        ),
      },
      {
        id: "rejectedCount",
        header: "Unreadable",
        meta: { align: "right" },
        cell: ({ row }) => <div className="text-right tabular-nums">{row.original.rejectedCount}</div>,
      },
    ],
    [deviceName]
  )

  const items = data?.items ?? []
  const table = useReactTable({
    data: items,
    columns,
    getRowId: (run) => run.id,
    getCoreRowModel: getCoreRowModel(),
  })

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load sync history: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / (data?.limit ?? 20)))

  return (
    <div className="flex flex-col gap-4">
      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No imports yet."
        mobileCard={{ title: "when", subtitle: "direction", hidden: ["rejectedCount"] }}
      />
      <TablePagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
    </div>
  )
}
