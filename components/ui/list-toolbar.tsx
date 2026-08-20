"use client"

import * as React from "react"
import { FilterIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog"

/**
 * Toolbar above a list screen: search + primary action on the first row,
 * filters on the second.
 *
 * The problem this solves is specific. The employees directory renders four
 * `Select`s at fixed `w-[180px]`/`w-[160px]` inside a `flex flex-wrap` — at
 * 375px they wrap into a ragged 2+2 grid of half-width dropdowns whose trigger
 * labels ("All job positions") truncate to uselessness, and they push the
 * actual table below the fold before a single row is visible. Several other
 * screens have the same shape with one or two filters.
 *
 * Below `md` the filters collapse behind a single "Filters" button that opens
 * them in a sheet, with a badge showing how many are active so their presence
 * is never hidden. From `md` up they render inline exactly as before.
 */
export function ListToolbar({
  search,
  action,
  filters,
  activeFilterCount = 0,
  onClearFilters,
  className,
}: {
  /** The SearchInput. Full-width on mobile, natural width from sm up. */
  search?: React.ReactNode
  /** Primary action, e.g. an "Add Employee" button. */
  action?: React.ReactNode
  /**
   * Filter controls. Rendered inline at md+, and inside the filter sheet below
   * that — the same nodes in both places, so there's only one set of controls
   * and no state to keep in sync.
   */
  filters?: React.ReactNode
  /** Drives the badge on the mobile Filters button. */
  activeFilterCount?: number
  /** Shown as "Clear all" inside the sheet when any filter is active. */
  onClearFilters?: () => void
  className?: string
}) {
  const [filtersOpen, setFiltersOpen] = React.useState(false)
  const hasFilters = Boolean(filters)

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {/* Row 1: search + filter trigger + primary action.
          Search takes the full width on its own line on mobile so the query is
          actually readable while typing; from sm up everything sits inline. */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {search && <div className="w-full sm:max-w-xs">{search}</div>}
        <div className="flex items-center gap-2">
          {hasFilters && (
            <Button
              variant="outline"
              size="sm"
              className="md:hidden"
              onClick={() => setFiltersOpen(true)}
            >
              <FilterIcon data-icon="inline-start" />
              Filters
              {activeFilterCount > 0 && (
                <Badge variant="secondary" className="ml-1">
                  {activeFilterCount}
                </Badge>
              )}
            </Button>
          )}
          {action}
        </div>
      </div>

      {/* Row 2: filters inline, md and up only. */}
      {hasFilters && <div className="hidden flex-wrap items-center gap-2 md:flex">{filters}</div>}

      {/* Mobile filter sheet. Uses the shared Dialog, which below sm is already
          a bottom sheet (see ui/dialog.tsx), so this inherits the same
          presentation as every other modal instead of inventing a third one.
          [&_*[data-slot=select-trigger]]:w-full overrides the fixed pixel
          widths the callers set for the desktop inline layout — inside the
          sheet every control should span the full width. */}
      {hasFilters && (
        <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
          <DialogContent className="md:hidden">
            <DialogHeader>
              <DialogTitle>Filters</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-4 [&_[data-slot=select-trigger]]:w-full">
              {filters}
            </div>
            <DialogFooter>
              {onClearFilters && activeFilterCount > 0 && (
                <Button variant="outline" onClick={onClearFilters}>
                  Clear all
                </Button>
              )}
              <DialogClose render={<Button />}>Done</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
