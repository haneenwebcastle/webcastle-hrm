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

import type { AuditLogEntry } from "@/lib/api"
import { auditLogListQueryOptions } from "@/lib/queries/audit-log"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Badge } from "@/components/ui/badge"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { TablePagination } from "@/components/ui/table-pagination"

/** Read-only by design — see audit-log.routes.ts's doc comment: no write endpoint exists for this collection at all. */
export function AuditLogViewer({
  initialPage,
  companyId: initialCompanyId,
}: {
  initialPage: number
  // Cookie-derived, only meaningful for (and required by the API for) a
  // Super Admin actor — see audit-log/page.tsx. A non-superadmin's own
  // company is applied server-side regardless. Used only until the Zustand
  // store rehydrates (see `companyId` below) — same live-switch pattern as
  // employees-table.tsx / job-runs-table.tsx.
  companyId?: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [expandedId, setExpandedId] = React.useState<string | null>(null)
  const companyId = useActiveCompanyId(initialCompanyId)

  const page = Number(searchParams.get("page") ?? String(initialPage))
  const { data, isPending, isFetching, isError, error } = useQuery({
    ...auditLogListQueryOptions({ page, limit: 20, companyId }),
    placeholderData: keepPreviousData,
  })

  const pushPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams.toString())
    next.set("page", String(nextPage))
    router.push(`/dashboard/audit-log?${next.toString()}`)
  }

  const toggleExpanded = React.useCallback((id: string) => {
    setExpandedId((cur) => (cur === id ? null : id))
  }, [])

  const columns = React.useMemo<ColumnDef<AuditLogEntry>[]>(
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
        id: "actor",
        header: "Actor",
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span>{row.original.actorSnapshot.name}</span>
            <span className="text-xs text-muted-foreground">{row.original.actorSnapshot.email}</span>
          </div>
        ),
      },
      {
        id: "action",
        header: "Action",
        cell: ({ row }) => <Badge variant="outline">{row.original.action}</Badge>,
      },
      {
        id: "entity",
        header: "Entity",
        cell: ({ row }) => {
          const entry = row.original
          const label = getEntityLabel(entry)
          return (
            // A block element, not the inline <span> the TableCell used to
            // hold: this is the mobile card's title, and the card wraps its
            // title in `[&_*]:truncate`. On an inline element that rule's
            // `white-space: nowrap` still applies while its `overflow: hidden`
            // does not, so a long entity label (a document's original file
            // name, an email address) would run past the card edge and take
            // the viewport width with it instead of ellipsing.
            <div className="min-w-0" title={entry.entityId ?? undefined}>
              {entry.entityType}
              {label && <span className="text-muted-foreground"> · {label}</span>}
              {!label && entry.entityId && (
                <span className="text-muted-foreground"> · {entry.entityId}</span>
              )}
            </div>
          )
        },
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
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    // The expand state was already keyed by entry.id (it was the row `key`
    // before this became a TanStack table), and ResponsiveDataTable's
    // `expandedRowIds` is keyed by TanStack row id — which otherwise defaults
    // to the row index. Making row id === entry.id lets the one piece of
    // state drive both without a translation step.
    getRowId: (entry) => entry.id,
  })

  // The primitive takes a Set even though only one row can be open at a time,
  // so a single-entry set is the whole mapping.
  const expandedRowIds = React.useMemo(
    () => new Set(expandedId ? [expandedId] : []),
    [expandedId]
  )

  const renderExpanded = React.useCallback((row: Row<AuditLogEntry>) => {
    const entry = row.original
    return (
      // ResponsiveDataTable supplies the surrounding padding and background (a
      // colSpan cell on desktop, a bordered section inside the card on
      // mobile), so this is just the before/after/metadata split.
      // `min-w-0` on each cell is what lets the <pre> below scroll instead of
      // stretching its grid column — a grid item's default `min-width: auto`
      // means an unbroken 200-character JSON line would otherwise widen the
      // column, and with it the whole viewport.
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Before</p>
          <pre className="scrollbar-thin max-h-64 overflow-x-auto overflow-y-auto break-words rounded-md bg-background p-2 text-xs">
            {JSON.stringify(entry.before, null, 2) ?? "null"}
          </pre>
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">After</p>
          <pre className="scrollbar-thin max-h-64 overflow-x-auto overflow-y-auto break-words rounded-md bg-background p-2 text-xs">
            {JSON.stringify(entry.after, null, 2) ?? "null"}
          </pre>
        </div>
        {entry.metadata && (
          <div className="min-w-0 md:col-span-2">
            <p className="mb-1 text-xs font-medium text-muted-foreground">Metadata</p>
            <pre className="scrollbar-thin max-h-40 overflow-x-auto overflow-y-auto break-words rounded-md bg-background p-2 text-xs">
              {JSON.stringify(entry.metadata, null, 2)}
            </pre>
          </div>
        )}
      </div>
    )
  }, [])

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load audit log: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="flex flex-col gap-4">
      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No audit log entries found."
        renderExpanded={renderExpanded}
        expandedRowIds={expandedRowIds}
        onRowClick={(row) => toggleExpanded(row.original.id)}
        mobileCard={{
          // What the entry is *about* — "EmailTemplate · welcome_email" — is
          // how you pick one line out of a page of them; the actor repeats far
          // more often than the entity does.
          title: "entity",
          // Already a name-over-email stack, so it fills the subtitle slot on
          // its own.
          subtitle: "actor",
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
        onPageChange={pushPage}
      />
    </div>
  )
}

// "YYYY-MM" -> "August 2026" — same conversion as payroll-runs-table.tsx's
// formatYearMonth (no shared date-format utility exists yet), used below for
// PayrollRun audit entries, which have no name-like field of their own.
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

function formatYearMonth(yearMonth: string): string {
  const [year, month] = yearMonth.split("-")
  const monthIndex = Number(month) - 1
  if (!year || Number.isNaN(monthIndex) || monthIndex < 0 || monthIndex > 11) return yearMonth
  return `${MONTH_NAMES[monthIndex]} ${year}`
}

/**
 * Every recordAudit() call site across the app stores whatever `before`/
 * `after` payload it had on hand — those shapes differ per entity type
 * (WorkType has `name`, Setting/EmailTemplate are keyed by a human `key`
 * string, EmployeeDocument has `originalFileName`, PayrollRunAdjustment has
 * `label`, EmployeeSalaryAssignment has `employeeName`, etc.), but a handful
 * of field names cover the overwhelming majority of them. Reading
 * generically off `after`/`before` here means every entity type gets a
 * readable label for free — new modules don't need a matching change in
 * this component the way they would if this were a per-entityType switch
 * statement — while the raw entityId (the actual, unambiguous foreign key)
 * is still always shown alongside it, never replaced.
 */
const getEntityLabel = (entry: AuditLogEntry): string | null => {
  const payload = (entry.after ?? entry.before) as Record<string, unknown> | null | undefined
  if (!payload || typeof payload !== "object") return null
  const candidate =
    payload.name ??
    payload.key ??
    payload.slug ??
    payload.originalFileName ??
    payload.email ??
    payload.label ??
    payload.employeeName;
  if (typeof candidate === "string" && candidate.length > 0) return candidate
  // PayrollRun's identifying attribute is its pay period, not a name — format
  // it the same human-readable way the rest of the payroll UI does.
  if (typeof payload.yearMonth === "string" && payload.yearMonth.length > 0) {
    return formatYearMonth(payload.yearMonth)
  }
  return null
}
