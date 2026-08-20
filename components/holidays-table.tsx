"use client"

import * as React from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon, PencilIcon, PlusIcon, TrashIcon } from "lucide-react"

import type { Holiday } from "@/lib/api"
import { deleteHolidayAction } from "@/app/dashboard/holiday-calendars/actions"
import { holidayKeys, holidaysListQueryOptions } from "@/lib/queries/holidays"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { useConfirm } from "@/components/providers/confirm-provider"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { HolidayFormDialog } from "@/components/holiday-form-dialog"

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

function yearMonthLabel(year: number, month: number): string {
  return `${MONTH_LABELS[month]} ${year}`
}

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function formatDateLabel(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  })
}

interface HolidaysTableProps {
  holidayCalendarId: string
  /** Cookie-derived initial value only — see attendance-calendar.tsx's identical prop for why the live, switcher-reactive companyId is resolved via useActiveCompanyId instead of trusting a static prop. */
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

/**
 * Month-grid calendar for one holiday calendar's dated entries — same
 * visual language as attendance-calendar.tsx (bordered min-h-16 cells, day
 * number + stacked small text, chevron month nav, click-a-day dialog) so
 * this reads consistently with the rest of the app instead of introducing a
 * third distinct "how we show a month of dates" pattern. Replaces the old
 * plain table: a calendar makes gaps/clusters (e.g. a run of holidays
 * around a festival) visible at a glance, which a flat list of rows never
 * did.
 *
 * Fetches the WHOLE calendar's holidays once (same page:1/limit:100 as the
 * table version this replaced — a holiday calendar rarely exceeds ~100
 * entries/year) rather than re-querying per displayed month, so navigating
 * between months is instant with no extra round trip.
 */
export function HolidaysTable({ holidayCalendarId, initialCompanyId, canCreate, canEdit, canDelete }: HolidaysTableProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const now = new Date()
  const [year, setYear] = React.useState(now.getFullYear())
  const [month, setMonth] = React.useState(now.getMonth()) // 0-indexed
  const [selectedDate, setSelectedDate] = React.useState<string | null>(null)
  const [formDialog, setFormDialog] = React.useState<
    { mode: "create"; date: string } | { mode: "edit"; holiday: Holiday } | null
  >(null)

  // companyId is required for a Super Admin actor (see attendance-calendar.tsx
  // and its many siblings for the same "no companyId is required for a
  // Super Admin" 400 this was fixed for) — this list was the one place in
  // the holiday-calendars module that never threaded it through, which is
  // exactly why GET /holidays 400ed here while the parent calendars list
  // worked fine.
  const listParams = { holidayCalendarId, companyId, page: 1, limit: 100 }
  const { data, isPending, isError, error } = useQuery(holidaysListQueryOptions(listParams))

  const invalidate = () => queryClient.invalidateQueries({ queryKey: holidayKeys.all })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteHolidayAction(id, holidayCalendarId),
  })

  const handleDelete = React.useCallback(
    async (holiday: Holiday) => {
      const confirmed = await confirm({
        title: `Delete "${holiday.name}"?`,
        description: "This can't be undone.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync(holiday.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${holiday.name} deleted`)
      await invalidate()
      setSelectedDate(null)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const holidaysByDate = React.useMemo(() => {
    const map = new Map<string, Holiday[]>()
    for (const holiday of data?.items ?? []) {
      const key = holiday.date.slice(0, 10)
      const existing = map.get(key)
      if (existing) existing.push(holiday)
      else map.set(key, [holiday])
    }
    return map
  }, [data])

  const goToMonth = (delta: number) => {
    let nextMonth = month + delta
    let nextYear = year
    if (nextMonth < 0) {
      nextMonth = 11
      nextYear -= 1
    } else if (nextMonth > 11) {
      nextMonth = 0
      nextYear += 1
    }
    setMonth(nextMonth)
    setYear(nextYear)
  }

  const firstWeekday = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const cells: (number | null)[] = []
  for (let i = 0; i < firstWeekday; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)

  // Rows for the List tab: only the displayed month's days that actually
  // carry a holiday, chronologically. A holiday calendar is sparse by
  // definition (a handful of entries a month), so listing all 31 days would
  // be almost entirely empty rows — the whole point of the list is that it
  // fits on one screen. Read off the same holidaysByDate map the grid uses,
  // so navigating months stays instant with no extra round trip (see the
  // component doc above).
  const agendaDays: { key: string; day: number; holidays: Holiday[] }[] = []
  for (let d = 1; d <= daysInMonth; d++) {
    const key = dateKey(year, month, d)
    const holidays = holidaysByDate.get(key)
    if (!holidays || holidays.length === 0) continue
    agendaDays.push({ key, day: d, holidays })
  }

  const selectedHolidays = selectedDate ? holidaysByDate.get(selectedDate) ?? [] : []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" render={<Link href="/dashboard/holiday-calendars" />}>
          <ArrowLeftIcon data-icon="inline-start" />
          Back to calendars
        </Button>
        {canCreate && (
          <Button
            size="sm"
            onClick={() =>
              setFormDialog({ mode: "create", date: dateKey(now.getFullYear(), now.getMonth(), now.getDate()) })
            }
          >
            <PlusIcon data-icon="inline-start" />
            Add Holiday
          </Button>
        )}
      </div>

      {/* Calendar/List toggle rather than the breakpoint swap
          attendance-calendar.tsx and shift-schedule-calendar.tsx take. The
          grid is what makes clusters visible (see the component doc above)
          and stays the default on every width, but a flat month list is
          genuinely useful on a desktop too — it's what the table this
          replaced was good at, and HR checking "what did we declare in
          March" wants to read names, not decode 5-character truncations.
          Since both views are wanted on any device, this is a real choice
          and gets a control instead of a media query. Nothing is lost on a
          phone either: the Calendar tab is still reachable there, which is
          where tapping an empty day to add a holiday on it lives. */}
      <Tabs defaultValue="calendar" className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{yearMonthLabel(year, month)}</span>
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="icon" className="size-7" onClick={() => goToMonth(-1)} aria-label="Previous month">
                <ChevronLeftIcon className="size-4" />
              </Button>
              <Button type="button" variant="outline" size="icon" className="size-7" onClick={() => goToMonth(1)} aria-label="Next month">
                <ChevronRightIcon className="size-4" />
              </Button>
            </div>
          </div>
          <TabsList>
            <TabsTrigger value="calendar">Calendar</TabsTrigger>
            <TabsTrigger value="list">List</TabsTrigger>
          </TabsList>
        </div>

        {isError ? (
          <p className="text-sm text-destructive">
            Failed to load holidays: {error instanceof Error ? error.message : "Unknown error"}
          </p>
        ) : isPending ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <TabsContent value="calendar">
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAY_LABELS.map((label) => (
                  <div key={label} className="pb-1 text-center text-xs font-medium text-muted-foreground">
                    {label}
                  </div>
                ))}
                {cells.map((day, index) => {
                  if (day === null) {
                    return <div key={`blank-${index}`} />
                  }
                  const key = dateKey(year, month, day)
                  const holidays = holidaysByDate.get(key) ?? []
                  const first = holidays[0]
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => (holidays.length > 0 || canCreate) && setSelectedDate(key)}
                      className={cn(
                        // Same /15-not-/60 neutral tint reasoning as
                        // attendance-calendar.tsx's cells — this grid also sits
                        // directly on the page background, not inside a Card.
                        "flex min-h-16 flex-col gap-0.5 rounded-md border p-1.5 text-left text-xs transition-colors hover:bg-muted/25",
                        holidays.length === 0 && "bg-muted/15"
                      )}
                    >
                      <span className="font-medium">{day}</span>
                      {first ? (
                        <span className="truncate text-emerald-600 dark:text-emerald-400">{first.name}</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                      {holidays.length > 1 && (
                        <span className="text-[10px] text-muted-foreground">+{holidays.length - 1} more</span>
                      )}
                      {first?.isOptional && (
                        <Badge variant="outline" className="w-fit px-1 py-0 text-[9px]">
                          Optional
                        </Badge>
                      )}
                    </button>
                  )
                })}
              </div>
            </TabsContent>

            <TabsContent value="list">
              {agendaDays.length === 0 ? (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No holidays in {yearMonthLabel(year, month)}.
                </p>
              ) : (
                <div className="divide-y overflow-hidden rounded-md border">
                  {agendaDays.map(({ key, day, holidays }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDate(key)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/25"
                    >
                      <span className="flex w-9 shrink-0 flex-col items-center leading-tight">
                        <span className="text-sm font-medium">{day}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {WEEKDAY_LABELS[new Date(year, month, day).getDay()]}
                        </span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        {holidays.map((holiday) => (
                          <span key={holiday.id} className="flex flex-wrap items-center gap-1.5">
                            <span className="min-w-0 truncate text-sm text-emerald-600 dark:text-emerald-400">
                              {holiday.name}
                            </span>
                            {holiday.isOptional && (
                              <Badge variant="outline" className="px-1 py-0 text-[10px]">
                                Optional
                              </Badge>
                            )}
                            {!holiday.isActive && (
                              <Badge variant="outline" className="px-1 py-0 text-[10px] text-muted-foreground">
                                Inactive
                              </Badge>
                            )}
                          </span>
                        ))}
                      </span>
                      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              )}
            </TabsContent>
          </>
        )}
      </Tabs>

      <Dialog
        open={!!selectedDate}
        onOpenChange={(open) => {
          if (!open) setSelectedDate(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          {selectedDate && (
            <>
              <DialogHeader>
                <DialogTitle>{formatDateLabel(selectedDate)}</DialogTitle>
              </DialogHeader>
              <div className="flex flex-1 flex-col gap-3 px-6 pb-6">
                {selectedHolidays.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No holiday on this date yet.</p>
                ) : (
                  selectedHolidays.map((holiday) => (
                    <div
                      key={holiday.id}
                      className="flex items-center justify-between gap-2 rounded-md border p-2"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">{holiday.name}</span>
                          {holiday.isOptional && <Badge variant="outline">Optional</Badge>}
                          {!holiday.isActive && (
                            <Badge variant="outline" className="text-muted-foreground">
                              Inactive
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-muted-foreground"
                            onClick={() => setFormDialog({ mode: "edit", holiday })}
                            aria-label={`Edit ${holiday.name}`}
                          >
                            <PencilIcon className="size-3.5" />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-muted-foreground"
                            onClick={() => void handleDelete(holiday)}
                            aria-label={`Delete ${holiday.name}`}
                          >
                            <TrashIcon className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
                {canCreate && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setFormDialog({ mode: "create", date: selectedDate })}
                  >
                    <PlusIcon data-icon="inline-start" />
                    Add another holiday on this date
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {formDialog && (
        <HolidayFormDialog
          mode={formDialog.mode}
          holiday={formDialog.mode === "edit" ? formDialog.holiday : undefined}
          holidayCalendarId={holidayCalendarId}
          companyId={companyId}
          defaultDate={formDialog.mode === "create" ? formDialog.date : undefined}
          onOpenChange={(open) => {
            if (!open) setFormDialog(null)
          }}
        />
      )}
    </div>
  )
}
