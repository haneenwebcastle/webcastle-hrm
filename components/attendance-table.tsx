"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon } from "lucide-react"

import type { Attendance } from "@/lib/api"
import { attendanceListQueryOptions } from "@/lib/queries/attendance"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { AttendanceStatusBadge } from "@/components/attendance-status-badge"
import { RegularizationDialog } from "@/components/regularization-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

function monthLabel(date: Date): string {
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" })
}

function monthRange(date: Date): { from: string; to: string } {
  const from = new Date(Date.UTC(date.getFullYear(), date.getMonth(), 1))
  const to = new Date(Date.UTC(date.getFullYear(), date.getMonth() + 1, 0))
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) }
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString()
}

function formatTime(iso: string | null): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

interface AttendanceTableProps {
  initialCompanyId?: string
  canExport: boolean
}

export function AttendanceTable({ initialCompanyId, canExport }: AttendanceTableProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const [month, setMonth] = React.useState(() => new Date())
  const [page, setPage] = React.useState(1)
  const [regularizationDate, setRegularizationDate] = React.useState<string | null>(null)

  const { from, to } = monthRange(month)
  const listParams = { companyId, from, to, page, limit: 20 }

  // placeholderData's sameScope guard now lives in attendanceListQueryOptions
  // itself (lib/queries/attendance.ts) — no override needed here. A bare
  // `placeholderData: keepPreviousData` at this call site used to shadow
  // that guard entirely (an object spread's own later key always wins),
  // which meant switching companies could still flash the OLD company's
  // rows here while the new company's request was in flight.
  const { data, isPending, isFetching, isError, error } = useQuery(attendanceListQueryOptions(listParams))

  const changeMonth = (delta: number) => {
    setMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
    setPage(1)
  }

  const columns = React.useMemo<ColumnDef<Attendance>[]>(
    () => [
      {
        accessorKey: "date",
        header: "Date",
        cell: ({ row }) => formatDate(row.original.date),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <AttendanceStatusBadge status={row.original.status} />,
      },
      {
        id: "checkInAt",
        header: "Check In",
        cell: ({ row }) => formatTime(row.original.checkInAt),
      },
      {
        id: "checkOutAt",
        header: "Check Out",
        cell: ({ row }) => formatTime(row.original.checkOutAt),
      },
      {
        id: "workedMinutes",
        header: "Worked",
        cell: ({ row }) => `${(row.original.workedMinutes / 60).toFixed(1)}h`,
      },
      {
        id: "flags",
        header: "Flags",
        cell: ({ row }) => (
          <div className="flex gap-1">
            {row.original.isLate && <span className="text-xs text-amber-600">Late</span>}
            {row.original.isEarlyOut && <span className="text-xs text-amber-600">Early out</span>}
          </div>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRegularizationDate(row.original.date.slice(0, 10))}
          >
            Request regularization
          </Button>
        ),
      },
    ],
    []
  )

  const items = data?.items ?? []
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  const reportHref = `/api/attendance/report?from=${from}&to=${to}${companyId ? `&companyId=${companyId}` : ""}`

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load attendance history: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => changeMonth(-1)} aria-label="Previous month">
            <ChevronLeftIcon />
          </Button>
          <span className="min-w-36 text-center text-sm font-medium">{monthLabel(month)}</span>
          <Button variant="outline" size="icon" onClick={() => changeMonth(1)} aria-label="Next month">
            <ChevronRightIcon />
          </Button>
        </div>
        {canExport && (
          <a href={reportHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <DownloadIcon data-icon="inline-start" />
            Download report
          </a>
        )}
      </div>

      <div
        className={`overflow-hidden rounded-lg border transition-opacity ${
          isFetching && !isPending ? "opacity-60" : ""
        }`}
      >
        <Table>
          <TableHeader className="bg-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isPending ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  No attendance records for this month.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Page {data?.page ?? page} of {totalPages} ({total} total)
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {regularizationDate && (
        <RegularizationDialog
          date={regularizationDate}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setRegularizationDate(null)
          }}
        />
      )}
    </div>
  )
}
