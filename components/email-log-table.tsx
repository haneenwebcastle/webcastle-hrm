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

import type { EmailLog, EmailLogStatus } from "@/lib/api"
import { emailLogListQueryOptions } from "@/lib/queries/email-log"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { EmailLogStatusBadge } from "@/components/email-log-status-badge"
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

const STATUS_OPTIONS: { value: EmailLogStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "sent", label: "Sent" },
  { value: "failed", label: "Failed" },
  { value: "bounced", label: "Bounced" },
]

/** FR-9.6's send log viewer — mirrors job-runs-table.tsx's shape (paginated table, expand a row for detail). Read-only: rows are written internally by whatever actually sent the email. */
export function EmailLogTable({
  initialPage,
  companyId: initialCompanyId,
}: {
  initialPage: number
  // Cookie-derived — see email-log/page.tsx. Used only until the Zustand
  // store rehydrates (see `companyId` below), same live-switch pattern as
  // employees-table.tsx / job-runs-table.tsx / audit-log-viewer.tsx.
  companyId?: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [expandedId, setExpandedId] = React.useState<string | null>(null)
  const companyId = useActiveCompanyId(initialCompanyId)

  const page = Number(searchParams.get("page") ?? String(initialPage))
  const status = (searchParams.get("status") as EmailLogStatus | null) ?? undefined

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...emailLogListQueryOptions({ page, limit: 20, companyId, status }),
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
    router.push(`/dashboard/email-log?${params.toString()}`)
  }

  const toggleExpanded = React.useCallback((id: string) => {
    setExpandedId((cur) => (cur === id ? null : id))
  }, [])

  const columns = React.useMemo<ColumnDef<EmailLog>[]>(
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
        id: "to",
        header: "To",
        cell: ({ row }) => <div className="max-w-56 truncate">{row.original.to.join(", ")}</div>,
      },
      {
        id: "subject",
        header: "Subject",
        cell: ({ row }) => <div className="max-w-72 truncate">{row.original.subject}</div>,
      },
      {
        id: "type",
        header: "Type",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.templateType ?? "Ad-hoc"}</span>
        ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => <EmailLogStatusBadge status={row.original.status} />,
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
    // The expand state was already keyed by log.id (it was the row `key`
    // before this became a TanStack table), and ResponsiveDataTable's
    // `expandedRowIds` is keyed by TanStack row id — which otherwise defaults
    // to the row index. Making row id === log.id lets the one piece of state
    // drive both without a translation step.
    getRowId: (log) => log.id,
  })

  // The primitive takes a Set even though only one row can be open at a time,
  // so a single-entry set is the whole mapping.
  const expandedRowIds = React.useMemo(
    () => new Set(expandedId ? [expandedId] : []),
    [expandedId]
  )

  const renderExpanded = React.useCallback((row: Row<EmailLog>) => {
    const log = row.original
    return (
      // ResponsiveDataTable supplies the surrounding padding and background (a
      // colSpan cell on desktop, a bordered section inside the card on
      // mobile), so this is just the recipients/error split.
      // `min-w-0` on each cell keeps a long address list or a stack trace from
      // widening its grid column — a grid item defaults to `min-width: auto`,
      // so without it the <pre> stretches the column rather than scrolling.
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Recipients</p>
          <p className="break-words text-xs">To: {log.to.join(", ") || "—"}</p>
          {log.cc.length > 0 && <p className="break-words text-xs">CC: {log.cc.join(", ")}</p>}
          {log.bcc.length > 0 && <p className="break-words text-xs">BCC: {log.bcc.join(", ")}</p>}
          {log.messageId && (
            <p className="mt-1 break-words text-xs text-muted-foreground">
              Message ID: {log.messageId}
            </p>
          )}
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Error</p>
          <pre className="scrollbar-thin max-h-40 overflow-x-auto overflow-y-auto break-words rounded-md bg-background p-2 text-xs">
            {log.error ?? "—"}
          </pre>
        </div>
      </div>
    )
  }, [])

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load email log: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="flex flex-col gap-4">
      {/* No search and no create action on this screen (the log is written
          internally), so ListToolbar carries only the status filter — which
          below md collapses behind its "Filters" button with an active count,
          instead of a lone dropdown sitting above the list. */}
      <ListToolbar
        activeFilterCount={status ? 1 : 0}
        onClearFilters={() => pushParams({ status: "all" })}
        filters={
          <Select value={status ?? "all"} onValueChange={(value) => pushParams({ status: value as string })}>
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
        emptyMessage="No emails sent yet."
        renderExpanded={renderExpanded}
        expandedRowIds={expandedRowIds}
        onRowClick={(row) => toggleExpanded(row.original.id)}
        mobileCard={{
          // The subject is what a human reads to recognise a send; "When" is
          // too uniform to scan and the recipient repeats across many rows.
          title: "subject",
          subtitle: "to",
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
