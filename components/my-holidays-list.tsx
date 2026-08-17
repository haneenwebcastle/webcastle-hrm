"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronLeftIcon, ChevronRightIcon, PartyPopperIcon } from "lucide-react"

import { myHolidaysQueryOptions } from "@/lib/queries/my-holidays"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

function formatDayLabel(dateStr: string): string {
  return new Date(`${dateStr.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
  })
}

interface MyHolidaysListProps {
  initialYear: number
  /** Cookie-derived initial value only — see attendance-calendar.tsx's identical prop for why the live, switcher-reactive companyId is resolved via useActiveCompanyId instead of trusting a static prop. */
  initialCompanyId?: string
}

/**
 * Simple list grouped by month — confirmed with the user over a calendar
 * grid, since a year's holidays are sparse (a handful of dates per month at
 * most) and a grid mostly shows empty cells. A year switcher is included
 * because the user's own stated workflow explicitly involves setting up next
 * year's calendar in advance (e.g. building out "2027 Holidays" while still
 * in 2026), so employees should be able to check ahead too.
 */
export function MyHolidaysList({ initialYear, initialCompanyId }: MyHolidaysListProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const [year, setYear] = React.useState(initialYear)

  const { data, isPending, isError, error } = useQuery(myHolidaysQueryOptions({ year, companyId }))

  const groupedByMonth = React.useMemo(() => {
    const groups = new Map<number, typeof data>()
    for (const holiday of data ?? []) {
      const month = new Date(`${holiday.date.slice(0, 10)}T00:00:00`).getMonth()
      const existing = groups.get(month)
      if (existing) existing.push(holiday)
      else groups.set(month, [holiday])
    }
    for (const list of groups.values()) {
      list?.sort((a, b) => a.date.localeCompare(b.date))
    }
    return groups
  }, [data])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{year}</span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-7"
            onClick={() => setYear((y) => y - 1)}
            aria-label="Previous year"
          >
            <ChevronLeftIcon className="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-7"
            onClick={() => setYear((y) => y + 1)}
            aria-label="Next year"
          >
            <ChevronRightIcon className="size-4" />
          </Button>
        </div>
      </div>

      {isError ? (
        <p className="text-sm text-destructive">
          Failed to load holidays: {error instanceof Error ? error.message : "Unknown error"}
        </p>
      ) : isPending ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading…</p>
      ) : !data || data.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
          <PartyPopperIcon className="size-6" />
          <p>No holidays found for {year} yet.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {MONTH_LABELS.map((label, month) => {
            const holidays = groupedByMonth.get(month)
            if (!holidays || holidays.length === 0) return null
            return (
              <div key={month} className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>
                <div className="flex flex-col gap-1.5">
                  {holidays.map((holiday) => (
                    <div
                      key={holiday.id}
                      className="flex items-center justify-between gap-2 rounded-md border p-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-16 shrink-0 text-xs text-muted-foreground">
                          {formatDayLabel(holiday.date)}
                        </span>
                        <span className="text-sm font-medium">{holiday.name}</span>
                      </div>
                      {holiday.isOptional && <Badge variant="outline">Optional</Badge>}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
