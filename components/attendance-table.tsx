"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon } from "lucide-react"

import type { Attendance } from "@/lib/api"
import { cn } from "@/lib/utils"
import { attendanceListQueryOptions } from "@/lib/queries/attendance"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { AttendanceStatusBadge } from "@/components/attendance-status-badge"
import { RegularizationDialog } from "@/components/regularization-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { TablePagination } from "@/components/ui/table-pagination"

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
      {/* Deliberately not a ListToolbar: this screen has no search and no
          create action — the toolbar is month navigation plus an export link,
          so there is nothing for ListToolbar's search/filter split to hold.
          It stays flex-wrap. At 375px the month group measures ~248px (two
          44px touch-sized icon buttons + the 144px min-w-36 label + gaps),
          which fits the 343px content box, so the label never overflows; the
          export link is what wraps to a second line.

          Below sm the month group takes that whole first line and splits it
          `justify-between`, so Previous / Next sit at the left and right edges
          — reachable with either thumb — with the label centred in the gap
          between them, instead of all three clustering at the left with dead
          space beside them. `min-w-36` stays on the label so its width doesn't
          jump between "May 2026" and "September 2026" as you page through
          months. The export link then goes full width on the line it wrapped
          onto rather than sitting as a lone short button. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
          <Button variant="outline" size="icon" onClick={() => changeMonth(-1)} aria-label="Previous month">
            <ChevronLeftIcon />
          </Button>
          <span className="min-w-36 flex-1 text-center text-sm font-medium sm:flex-none">
            {monthLabel(month)}
          </span>
          <Button variant="outline" size="icon" onClick={() => changeMonth(1)} aria-label="Next month">
            <ChevronRightIcon />
          </Button>
        </div>
        {canExport && (
          <a
            href={reportHref}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "w-full justify-center sm:w-auto"
            )}
          >
            <DownloadIcon data-icon="inline-start" />
            Download report
          </a>
        )}
      </div>

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No attendance records for this month."
        mobileCard={{
          // The list is already scoped to one month by the nav above, so the
          // day is what tells one row from the next.
          title: "date",
          // Present / Absent / Half day decides whether the times below mean
          // anything, so it reads directly under the date.
          subtitle: "status",
          // "Request regularization" is a full text button rather than an icon
          // menu, but it is still this row's one action and belongs pinned
          // top-right like every other card's.
          actions: "actions",
        }}
      />

      {/* Page lives in local state here (not the URL) — `setPage` takes the
          absolute page TablePagination hands back. */}
      <TablePagination
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={setPage}
      />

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
