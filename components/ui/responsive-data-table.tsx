"use client"

import * as React from "react"
import { flexRender, type ColumnDef, type Row, type Table as TanStackTable } from "@tanstack/react-table"

import { cn } from "@/lib/utils"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

/**
 * The app's ~23 CRUD list screens all rendered the same thing: a
 * `useReactTable` instance piped straight into `<Table>`, wrapped in
 * `overflow-hidden rounded-lg border`, with a three-way `isPending → rows →
 * empty` body and an identical `isError` early return. On a phone that
 * produces a 4-to-8-column table squeezed into 343px — technically scrollable
 * (ui/table.tsx's container is `overflow-x-auto`) but unusable: you cannot see
 * an employee's name and their status at the same time, and the horizontal
 * scroll is invisible because nothing indicates it exists.
 *
 * This renders the SAME `ColumnDef[]` two ways — the real table from `md` up,
 * and a stacked card list below it — so a caller adopts it by swapping its
 * table JSX for one element and declaring which columns are the card's
 * headline, subtitle, meta and actions. No column definitions change, no data
 * fetching changes, no second query.
 *
 * ## Why both are always rendered, with CSS deciding
 *
 * The obvious alternative is `useIsMobile()` and render one. That breaks
 * server rendering: the server has no viewport, so it always emits the desktop
 * branch, and a phone then hydrates and swaps to cards — a visible flash on
 * every page load, plus a hydration mismatch. Every one of these pages is
 * server-prefetched (see the page.tsx of any dashboard route), so that flash
 * would hit the common path, not an edge case. Letting `md:hidden`
 * / `hidden md:block` choose is correct at first paint on both form factors.
 *
 * The cost is that cell render functions run twice per row. At the 20-row page
 * size these lists use that's ~150 extra cheap renders, and the hidden subtree
 * is `display:none` so it's excluded from layout, paint, and the accessibility
 * tree. That's the right trade for eliminating a hydration flash on every list
 * screen in the app.
 *
 * ## Breakpoint choice
 *
 * `md` (768px), not `sm` (640px). A 6-column table needs roughly 700px before
 * columns stop truncating, so `sm` would leave the 640–768px band (large
 * phones in landscape, small tablets) showing a cramped real table — the exact
 * state this exists to avoid. This also lines up with `useIsMobile()`'s 768px
 * in hooks/use-mobile.ts, so the sidebar becomes a drawer at the same width the
 * tables become cards.
 */

// No type parameter: every field here is a column *id* (a string), so this
// config never actually references the row type. Taking a `<TData>` it didn't
// use only meant every call site had to spell out a redundant type argument.
export interface MobileCardConfig {
  /**
   * Column id whose cell renders as the card headline. Pick the column a human
   * uses to recognise the row — usually a name. Required, because a card with
   * no clear headline is just a shuffled table row.
   */
  title: string
  /** Rendered directly beneath the title. Typically a code, email, or parent entity. */
  subtitle?: string
  /**
   * Rendered as label/value rows in the card body, in the order given. Defaults
   * to every column that isn't already spoken for by title/subtitle/actions and
   * isn't listed in `hidden`.
   */
  meta?: string[]
  /** Column id holding the row's action menu. Pinned to the card's top-right. */
  actions?: string
  /** Column ids to leave out of the card entirely (redundant or too wide to matter). */
  hidden?: string[]
}

interface ResponsiveDataTableProps<TData> {
  /** The caller's own TanStack table instance — this component never creates one. */
  table: TanStackTable<TData>
  columns: ColumnDef<TData>[]
  mobileCard: MobileCardConfig
  /** First load, no data yet. Renders a skeleton rather than an empty frame. */
  isPending?: boolean
  /** Background refetch with data already on screen. Dims instead of blanking. */
  isFetching?: boolean
  emptyMessage?: string
  /**
   * Optional expandable detail, for the audit-log / email-log / job-run family
   * that shows a row plus a drill-down. On desktop this becomes a full-width
   * `colSpan` row beneath the row; on mobile it renders inside the card.
   */
  renderExpanded?: (row: Row<TData>) => React.ReactNode
  /** Which rows are currently expanded, by row id. Only used with `renderExpanded`. */
  expandedRowIds?: Set<string>
  /** Called when a row is activated. With `renderExpanded`, wire this to your toggle. */
  onRowClick?: (row: Row<TData>) => void
  className?: string
}

/** Resolves a column id to its rendered cell for one row. */
function renderCellById<TData>(row: Row<TData>, columnId: string): React.ReactNode {
  const cell = row.getVisibleCells().find((c) => c.column.id === columnId)
  if (!cell) return null
  return flexRender(cell.column.columnDef.cell, cell.getContext())
}

/** Resolves a column id to its header text, for use as a card meta label. */
function headerLabelById<TData>(table: TanStackTable<TData>, columnId: string): string {
  const column = table.getAllColumns().find((c) => c.id === columnId)
  const header = column?.columnDef.header
  // Only a plain string header can become a label. A function header (e.g. a
  // right-aligned wrapper div) is dropped rather than rendered into a <dt>,
  // which would inject that wrapper's own layout markup into the card.
  //
  // If you have a column that needs BOTH a card label and a non-default header
  // alignment — currency columns being the whole motivating case — give it a
  // plain string header and set `meta: { align: "right" }` instead of reaching
  // for a function header. See ColumnAlignMeta below.
  return typeof header === "string" ? header : ""
}

/**
 * Opt-in column alignment, read off TanStack's `columnDef.meta`.
 *
 * Currency columns want a right-aligned header AND a card label. Those used to
 * be mutually exclusive: alignment was expressed by making `header` a function
 * returning `<div className="text-right">`, and a function header can't become
 * a card label (see headerLabelById). Declaring alignment as data instead lets
 * the primitive right-align the `<th>` itself, so the header can stay a plain
 * string and serve both layouts.
 *
 * Usage in a column definition:
 *   { id: "net", header: "Net Pay", meta: { align: "right" }, cell: ... }
 */
export interface ColumnAlignMeta {
  align?: "left" | "right" | "center"
  /**
   * Extra classes for this column's `<th>` only. The escape hatch for the
   * handful of things alignment can't express — most usefully `w-px` on a
   * trailing action column, which collapses it to its content width instead of
   * letting auto table layout hand it an equal share.
   */
  headerClassName?: string
}

function alignClassFor(align: ColumnAlignMeta["align"]): string | undefined {
  if (align === "right") return "text-right"
  if (align === "center") return "text-center"
  return undefined
}

export function ResponsiveDataTable<TData>({
  table,
  columns,
  mobileCard,
  isPending = false,
  isFetching = false,
  emptyMessage = "No results found.",
  renderExpanded,
  expandedRowIds,
  onRowClick,
  className,
}: ResponsiveDataTableProps<TData>) {
  const rows = table.getRowModel().rows
  const hasRows = rows.length > 0

  // Derived once per render rather than per row — `meta` defaulting has to walk
  // every column, and doing that inside the row loop would make it O(rows×cols).
  const metaColumnIds = React.useMemo(() => {
    if (mobileCard.meta) return mobileCard.meta
    const spokenFor = new Set(
      [mobileCard.title, mobileCard.subtitle, mobileCard.actions, ...(mobileCard.hidden ?? [])].filter(
        Boolean
      ) as string[]
    )
    return table
      .getAllColumns()
      .map((c) => c.id)
      .filter((id) => !spokenFor.has(id))
  }, [mobileCard, table])

  const dimmed = isFetching && !isPending

  return (
    <div className={cn("transition-opacity", dimmed && "opacity-60", className)}>
      {/* ── Desktop: the real table, md and up ───────────────────────────── */}
      <div className="hidden overflow-hidden rounded-lg border md:block">
        <Table>
          <TableHeader className="bg-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const columnMeta = header.column.columnDef.meta as ColumnAlignMeta | undefined
                  return (
                    <TableHead
                      key={header.id}
                      // TableHead is text-left by default; a column declaring
                      // `meta: { align: "right" }` gets its header aligned to
                      // match its cells without needing a function header.
                      className={cn(alignClassFor(columnMeta?.align), columnMeta?.headerClassName)}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isPending ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center text-muted-foreground"
                >
                  Loading…
                </TableCell>
              </TableRow>
            ) : hasRows ? (
              rows.map((row) => (
                <React.Fragment key={row.id}>
                  <TableRow
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={onRowClick ? "cursor-pointer" : undefined}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                  {renderExpanded && expandedRowIds?.has(row.id) && (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="bg-muted/30 p-4">
                        {renderExpanded(row)}
                      </TableCell>
                    </TableRow>
                  )}
                </React.Fragment>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* ── Mobile: stacked cards, below md ──────────────────────────────── */}
      <div className="flex flex-col gap-2 md:hidden">
        {isPending ? (
          // Three skeleton cards rather than a spinner: the list's shape is
          // known ahead of the data, so showing it avoids the layout jump a
          // centred spinner causes when rows finally arrive.
          <>
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-lg border p-3">
                <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
                <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-muted" />
                <div className="mt-3 h-3 w-2/3 animate-pulse rounded bg-muted" />
              </div>
            ))}
          </>
        ) : hasRows ? (
          rows.map((row) => {
            const isExpanded = expandedRowIds?.has(row.id) ?? false
            return (
              <div
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  "rounded-lg border bg-card p-3 text-sm",
                  onRowClick && "cursor-pointer active:bg-muted/50"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  {/* min-w-0 so long names/emails truncate inside the card
                      instead of forcing it wider than the viewport. */}
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="font-medium [&_*]:truncate">
                      {renderCellById(row, mobileCard.title)}
                    </div>
                    {mobileCard.subtitle && (
                      <div className="text-xs text-muted-foreground">
                        {renderCellById(row, mobileCard.subtitle)}
                      </div>
                    )}
                  </div>
                  {mobileCard.actions && (
                    <div className="shrink-0">{renderCellById(row, mobileCard.actions)}</div>
                  )}
                </div>

                {metaColumnIds.length > 0 && (
                  // dl/dt/dd rather than divs: these really are label/value
                  // pairs, and the semantics are free here since the desktop
                  // table already carries its own <th> associations.
                  <dl className="mt-3 flex flex-col gap-1.5 border-t pt-2.5">
                    {metaColumnIds.map((columnId) => {
                      const label = headerLabelById(table, columnId)
                      return (
                        <div key={columnId} className="flex items-start justify-between gap-3">
                          <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
                          <dd className="min-w-0 text-right text-xs">
                            {renderCellById(row, columnId)}
                          </dd>
                        </div>
                      )
                    })}
                  </dl>
                )}

                {renderExpanded && isExpanded && (
                  <div className="mt-3 border-t pt-3">{renderExpanded(row)}</div>
                )}
              </div>
            )
          })
        ) : (
          <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
            {emptyMessage}
          </div>
        )}
      </div>
    </div>
  )
}
