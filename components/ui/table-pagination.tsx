"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/**
 * The pagination footer every list screen repeated verbatim:
 *
 *   <div className="flex items-center justify-between">
 *     <div className="text-sm text-muted-foreground">Page 1 of 3 (48 total)</div>
 *     <div className="flex gap-2"><Button>Previous</Button><Button>Next</Button></div>
 *   </div>
 *
 * On a 375px screen that row is tight: the count text and two buttons compete
 * for ~343px and `justify-between` shrinks the text rather than wrapping, so
 * "(48 total)" ends up clipped. Here the layout stacks — count above, buttons
 * below as an even 2-up split — and goes back to the single inline row from
 * `sm` up, which is what desktop has always looked like.
 */
export function TablePagination({
  page,
  totalPages,
  total,
  onPageChange,
  className,
  disabled = false,
}: {
  page: number
  totalPages: number
  /** Total row count across all pages. Omit if the endpoint doesn't report one. */
  total?: number
  onPageChange: (page: number) => void
  className?: string
  disabled?: boolean
}) {
  const canPrev = page > 1 && !disabled
  const canNext = page < totalPages && !disabled

  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="text-center text-sm text-muted-foreground sm:text-left">
        Page {page} of {totalPages}
        {total !== undefined && ` (${total} total)`}
      </div>
      {/* Buttons split the width evenly on mobile so both are comfortably
          tappable, and revert to auto-width from sm up. */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1 sm:flex-none"
          disabled={!canPrev}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1 sm:flex-none"
          disabled={!canNext}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  )
}
