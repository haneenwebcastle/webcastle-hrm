"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type Row,
} from "@tanstack/react-table"

import type { JobRun, JobRunStatus } from "@/lib/api"
import { jobRunsListQueryOptions } from "@/lib/queries/job-runs"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { JobStatusBadge } from "@/components/job-status-badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ListToolbar } from "@/components/ui/list-toolbar"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { TablePagination } from "@/components/ui/table-pagination"

const STATUS_OPTIONS: { value: JobRunStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "queued", label: "Queued" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
]

/** Read-only by design — see job-run.routes.ts's doc comment: jobs are enqueued by the system, never through this API. Mirrors audit-log-viewer.tsx's shape (same "expand a row for the JSON detail" pattern). */
export function JobRunsTable({
  initialPage,
  companyId: initialCompanyId,
}: {
  initialPage: number
  // Cookie-derived, only meaningful for a Super Admin actor — see
  // app/dashboard/jobs/page.tsx. A non-superadmin's own company is applied
  // server-side regardless. Used only until the Zustand store rehydrates
  // (see the `companyId` derivation below) — once it has, switching
  // companies in the sidebar updates this table's query instantly instead
  // of requiring a reload, same pattern as employees-table.tsx.
  companyId?: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [expandedId, setExpandedId] = React.useState<string | null>(null)
  const companyId = useActiveCompanyId(initialCompanyId)

  const page = Number(searchParams.get("page") ?? String(initialPage))
  const status = (searchParams.get("status") as JobRunStatus | null) ?? undefined

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...jobRunsListQueryOptions({ page, limit: 20, companyId, status }),
    placeholderData: keepPreviousData,
  })

  const pushParams = (next: { page?: number; status?: string }) => {
    const params = new URLSearchParams(searchParams.toString())
    if (next.page !== undefined) params.set("page", String(next.page))
    if (next.status !== undefined) {
      if (next.status === "all") params.delete("status")
      else params.set("status", next.status)
      params.delete("page")
    }
    router.push(`/dashboard/jobs?${params.toString()}`)
  }

  const toggleExpanded = React.useCallback((id: string) => {
    setExpandedId((cur) => (cur === id ? null : id))
  }, [])

  const columns = React.useMemo<ColumnDef<JobRun>[]>(
    () => [
      {
        id: "when",
        header: "When",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {new Date(row.original.createdAt).toLocaleString()}
          </span>
        ),
      },
      {
        id: "queue",
        header: "Queue",
        cell: ({ row }) => row.original.queueName,
      },
      {
        id: "job",
        header: "Job",
        cell: ({ row }) => row.original.jobName,
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => <JobStatusBadge status={row.original.status} />,
      },
      {
        id: "attempts",
        header: "Attempts",
        cell: ({ row }) => <span className="text-muted-foreground">{row.original.attemptsMade}</span>,
      },
      {
        // Header-less on purpose: this is the expand affordance, not data. It
        // was the trailing `<TableHead />` before this became a ColumnDef.
        id: "details",
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {expandedId === row.original.id ? "Hide" : "Details"}
          </span>
        ),
      },
    ],
    [expandedId]
  )

  const items = data?.items ?? []
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    // The expand state was already keyed by run.id (it was the row `key`
    // before this became a TanStack table), and ResponsiveDataTable's
    // `expandedRowIds` is keyed by TanStack row id — which otherwise defaults
    // to the row index. Making row id === run.id lets the one piece of state
    // drive both without a translation step.
    getRowId: (run) => run.id,
  })

  // The primitive takes a Set even though only one row can be open at a time,
  // so a single-entry set is the whole mapping.
  const expandedRowIds = React.useMemo(
    () => new Set(expandedId ? [expandedId] : []),
    [expandedId]
  )

  const renderExpanded = React.useCallback((row: Row<JobRun>) => {
    const run = row.original
    return (
      // ResponsiveDataTable supplies the surrounding padding and background (a
      // colSpan cell on desktop, a bordered section inside the card on
      // mobile), so this is just the data/result split.
      // `min-w-0` on each cell is what lets the <pre> below scroll instead of
      // stretching its grid column — a grid item's default `min-width: auto`
      // means one long unbroken line of payload JSON or a stack trace would
      // otherwise widen the column, and with it the whole viewport.
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Data</p>
          <pre className="scrollbar-thin max-h-64 overflow-x-auto overflow-y-auto break-words rounded-md bg-background p-2 text-xs">
            {JSON.stringify(run.data, null, 2) ?? "null"}
          </pre>
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">
            {run.status === "failed" ? "Error" : "Result"}
          </p>
          <pre className="scrollbar-thin max-h-64 overflow-x-auto overflow-y-auto break-words rounded-md bg-background p-2 text-xs">
            {run.status === "failed" ? (run.error ?? "null") : JSON.stringify(run.result, null, 2)}
          </pre>
        </div>
      </div>
    )
  }, [])

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load job runs: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="flex flex-col gap-4">
      {/* No search and no create action on this screen (jobs are enqueued by
          the system), so ListToolbar carries only the status filter — which
          below md collapses behind its "Filters" button with an active count,
          instead of a lone dropdown sitting above the list. */}
      <ListToolbar
        activeFilterCount={status ? 1 : 0}
        onClearFilters={() => pushParams({ status: "all" })}
        filters={
          <Select
            value={status ?? "all"}
            onValueChange={(value) => pushParams({ status: value as string })}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No job runs found."
        renderExpanded={renderExpanded}
        expandedRowIds={expandedRowIds}
        onRowClick={(row) => toggleExpanded(row.original.id)}
        mobileCard={{
          // The job name is what a human is looking for ("payroll-calculate");
          // the queue it landed on is the coarser grouping above it.
          title: "job",
          subtitle: "queue",
          // Not a menu, but it is this row's one affordance, so it sits pinned
          // top-right where every other card's action lives. The whole card is
          // also a toggle via onRowClick.
          actions: "details",
        }}
      />

      {/* `page` here is the URL param rather than `data?.page`, so Previous /
          Next stay in step with the URL that drives the query even while a
          page transition is still in flight (this used to render
          `data?.page ?? page`, which lags by one during a keepPreviousData
          hand-off). */}
      <TablePagination
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={(p) => pushParams({ page: p })}
      />
    </div>
  )
}
