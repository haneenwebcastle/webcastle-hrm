"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeftIcon, ChevronRightIcon, PencilIcon } from "lucide-react"
import { toast } from "sonner"

import type { AttendanceCalendarEntry, AttendanceOverrideStatus } from "@/lib/api"
import { overrideAttendanceStatusAction } from "@/app/dashboard/attendance/actions"
import { attendanceCalendarQueryOptions, attendanceKeys } from "@/lib/queries/attendance"
import { noMembershipAttendanceMessage } from "@/lib/attendance-errors"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { useConfirm } from "@/components/providers/confirm-provider"
import { cn } from "@/lib/utils"
import {
  AttendanceCalendarStatusBadge,
  attendanceCalendarDotConfig,
} from "@/components/attendance-calendar-status-badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

const OVERRIDE_STATUS_OPTIONS: { label: string; value: AttendanceOverrideStatus }[] = [
  { label: "Present", value: "present" },
  { label: "Half Day", value: "half_day" },
  { label: "Absent", value: "absent" },
  { label: "On Leave", value: "on_leave" },
  { label: "LOP", value: "lop" },
]

interface AttendanceCalendarProps {
  membershipId?: string
  /**
   * Cookie-derived initial value only (see useActiveCompanyId's doc comment)
   * — this component resolves the live, switcher-reactive companyId itself
   * via that hook rather than trusting a static prop passed down once at
   * render time. It used to take a plain `companyId` prop instead, which on
   * the self-view page (a Server Component, resolved once per request) meant
   * switching companies in the sidebar never updated this component at all:
   * the check-in widget/stat cards above it (both already on
   * useActiveCompanyId) would start loading the new company while this grid
   * kept rendering the OLD company's cached data indefinitely, not just
   * during a brief refetch. Same fix as the other *-table.tsx components
   * take via `initialCompanyId` + `useActiveCompanyId`.
   */
  initialCompanyId?: string
  /** Whether this actor may PATCH .../override for this membership — see attendance.routes.ts's attendance.edit gate. Always false for a self-view (overriding your own attendance is a red flag). */
  canOverride?: boolean
  /**
   * True for HR's Employee Attendance Lookup, where there's no employee
   * selected yet until the caller searches one up — the calendar shouldn't
   * query (or render its grid) until `membershipId` is set. False (default)
   * for the self-view, which deliberately omits `membershipId` altogether so
   * the backend resolves it to the caller's own membership (see
   * attendance.service.ts's getAttendanceCalendar) — there, an "unset"
   * membershipId is the normal, query-ready state, not a missing selection.
   */
  requireSelection?: boolean
  /**
   * Notified whenever the grid's displayed month changes (including once on
   * mount) — lets a parent keep a month-totals summary (AttendanceSummaryCards)
   * in sync with whichever month this calendar is currently showing, instead
   * of the summary being pinned to "this calendar month" while the grid below
   * it has been navigated elsewhere. See app/dashboard/attendance/page.tsx's
   * AttendanceSelfView and employee-attendance-lookup-panel.tsx for the two
   * call sites that use this.
   */
  onMonthChange?: (yearMonth: string) => void
}

function yearMonthOf(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`
}

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function formatTime(iso?: string): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

function formatDateLabel(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  })
}

/**
 * Reusable month-grid attendance view — shared by the employee's own
 * Attendance page (canOverride=false) and HR's Employee Attendance Lookup
 * page (canOverride=true when the actor holds attendance.edit). Backed by
 * GET /attendance/calendar; the override form (only rendered when
 * canOverride is true) hits PATCH /attendance/:membershipId/:date/override.
 */
export function AttendanceCalendar({
  membershipId,
  initialCompanyId,
  canOverride = false,
  requireSelection = false,
  onMonthChange,
}: AttendanceCalendarProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const now = new Date()
  const [year, setYear] = React.useState(now.getFullYear())
  const [month, setMonth] = React.useState(now.getMonth()) // 0-indexed
  const [selectedDate, setSelectedDate] = React.useState<string | null>(null)
  const [overrideOpen, setOverrideOpen] = React.useState(false)
  const [overrideStatus, setOverrideStatus] = React.useState<AttendanceOverrideStatus>("present")
  const [overrideNote, setOverrideNote] = React.useState("")

  const yearMonth = yearMonthOf(year, month)
  const params = { companyId, membershipId, yearMonth }

  // Fires on mount and every month navigation — not on every render, since
  // onMonthChange is typically an inline arrow function from the parent and
  // would otherwise re-run this effect every render for no reason.
  /* eslint-disable react-hooks/exhaustive-deps */
  React.useEffect(() => {
    onMonthChange?.(yearMonth)
  }, [yearMonth])
  /* eslint-enable react-hooks/exhaustive-deps */

  const { data, isPending, isError, error } = useQuery({
    ...attendanceCalendarQueryOptions(params),
    enabled: requireSelection ? !!membershipId : true,
  })

  const entriesByDate = React.useMemo(() => {
    const map = new Map<string, AttendanceCalendarEntry>()
    for (const entry of data ?? []) {
      map.set(entry.date.slice(0, 10), entry)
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

  // Rows for the below-md agenda list (see the render below for why this
  // component gets a plain responsive swap rather than a Calendar/List Tabs
  // toggle). Read off the same entriesByDate map the grid uses, so this adds
  // no query — days the grid had nothing to say about are skipped instead of
  // producing empty rows. "Nothing to say" is exactly the dot config having
  // no label: the future/no_shift states render as a bare em dash in a cell,
  // which as a full-width row would be noise.
  const agendaDays: { key: string; day: number; entry: AttendanceCalendarEntry }[] = []
  for (let d = 1; d <= daysInMonth; d++) {
    const key = dateKey(year, month, d)
    const entry = entriesByDate.get(key)
    if (!entry || !attendanceCalendarDotConfig(entry.status).label) continue
    agendaDays.push({ key, day: d, entry })
  }

  const selectedEntry = selectedDate ? entriesByDate.get(selectedDate) : undefined

  const closeDialog = () => {
    setSelectedDate(null)
    setOverrideOpen(false)
    setOverrideNote("")
    setOverrideStatus("present")
  }

  const overrideMutation = useMutation({
    mutationFn: async () => {
      if (!membershipId || !selectedDate) throw new Error("Missing membership/date")
      const ok = await confirm({
        title: "Override attendance status?",
        description: `This will directly set ${formatDateLabel(selectedDate)} to "${
          OVERRIDE_STATUS_OPTIONS.find((o) => o.value === overrideStatus)?.label
        }". This bypasses the normal regularization approval flow and is recorded with your note.`,
        confirmLabel: "Override",
        variant: "destructive",
      })
      if (!ok) return null
      const result = await overrideAttendanceStatusAction(membershipId, selectedDate, {
        companyId,
        status: overrideStatus,
        note: overrideNote,
      })
      if ("error" in result) throw new Error(result.error)
      return result.attendance
    },
    onSuccess: (attendance) => {
      if (!attendance) return
      toast.success("Attendance status overridden")
      queryClient.invalidateQueries({ queryKey: attendanceKeys.calendars() })
      queryClient.invalidateQueries({ queryKey: attendanceKeys.lists() })
      closeDialog()
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to override attendance status")
    },
  })

  if (requireSelection && !membershipId) {
    return <p className="text-sm text-muted-foreground">Select an employee to view their attendance calendar.</p>
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          {MONTH_LABELS[month]} {year}
        </span>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="icon" className="size-7" onClick={() => goToMonth(-1)} aria-label="Previous month">
            <ChevronLeftIcon className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="icon" className="size-7" onClick={() => goToMonth(1)} aria-label="Next month">
            <ChevronRightIcon className="size-4" />
          </Button>
        </div>
      </div>

      {isError ? (
        noMembershipAttendanceMessage(error) ? (
          <p className="text-sm text-muted-foreground">{noMembershipAttendanceMessage(error)}</p>
        ) : (
          <p className="text-sm text-destructive">
            Failed to load the attendance calendar: {error instanceof Error ? error.message : "Unknown error"}
          </p>
        )
      ) : isPending ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          {/* Agenda list, below md only — a plain responsive swap rather than
              the Calendar/List Tabs toggle holidays-table.tsx uses. Two of
              this component's three call sites already wrap it in tabs of
              their own (AttendanceSelfView's Calendar/Table pair and
              employee-detail-tabs.tsx's Attendance panel), and a second
              TabsList nested inside a "Calendar" tab reads as a bug rather
              than an option. Nobody would deliberately choose a 7-column
              grid at 375px either — ~45px per cell can't render a status
              label at all — and every day here stays tappable, so the
              toggle would buy nothing. */}
          <div className="md:hidden">
            {agendaDays.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No attendance recorded for {MONTH_LABELS[month]} {year}.
              </p>
            ) : (
              <div className="divide-y overflow-hidden rounded-md border">
                {agendaDays.map(({ key, day, entry }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDate(key)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/25"
                    title={entry.status}
                  >
                    <span className="flex w-9 shrink-0 flex-col items-center leading-tight">
                      <span className="text-sm font-medium">{day}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {WEEKDAY_LABELS[new Date(year, month, day).getDay()]}
                      </span>
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <AttendanceCalendarStatusBadge status={entry.status} />
                        {entry.status === "on_leave" && entry.leaveTypeName && (
                          <span className="min-w-0 truncate text-xs text-muted-foreground">
                            {entry.leaveTypeName}
                          </span>
                        )}
                      </span>
                      {(entry.isSandwichLop || entry.isManualOverride) && (
                        <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                          {entry.isSandwichLop && <span className="font-medium">(sandwich)</span>}
                          {entry.isManualOverride && (
                            <>
                              <PencilIcon className="size-2.5 shrink-0" aria-label="Manually overridden" />
                              <span>overridden</span>
                            </>
                          )}
                        </span>
                      )}
                    </span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="hidden grid-cols-7 gap-1 md:grid">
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
              const entry = entriesByDate.get(key)
              const dot = entry ? attendanceCalendarDotConfig(entry.status) : undefined
              const label = entry
                ? entry.status === "on_leave" && entry.leaveTypeName
                  ? entry.leaveTypeName
                  : dot?.label
                : undefined
              // Same visual language as shift-schedule-calendar.tsx's cells
              // (day number, then stacked small-text lines) — this component
              // just has two extra concepts the shift calendar doesn't (a
              // sandwich-LOP flag and an HR manual-override flag), which get
              // their own stacked lines/inline icon rather than a different UI
              // paradigm (the dot-indicator style from the prior pass).
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDate(key)}
                  className={cn(
                    // bg-muted/60 used to sit directly on the page's near-black
                    // --background (this grid isn't inside a Card, unlike most
                    // other surfaces), and --muted itself (oklch 0.269 in dark
                    // mode) is quite a bit lighter than --background (0.145) —
                    // so at 60% opacity a neutral cell blended to roughly the
                    // same lightness as a Card (0.205), popping out as a
                    // visible "slate" square against the surrounding
                    // near-black page. Dropping to /15 (and a lighter hover)
                    // keeps cells reading as "black, barely lit" instead.
                    "flex min-h-16 flex-col gap-0.5 rounded-md border p-1.5 text-left text-xs transition-colors hover:bg-muted/25",
                    dot?.muted && "bg-muted/15",
                    (entry?.status === "absent" || entry?.status === "lop") &&
                      "border-red-400 dark:border-red-700"
                  )}
                  title={entry?.status}
                >
                  <span className="flex items-center justify-between gap-1 font-medium">
                    {day}
                    {entry?.isManualOverride && (
                      <PencilIcon className="size-2.5 shrink-0 text-muted-foreground" aria-label="Manually overridden" />
                    )}
                  </span>
                  {label ? (
                    <span className={cn("truncate", dot?.textClassName)}>{label}</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                  {entry?.isSandwichLop && (
                    <span className="text-[10px] font-medium text-muted-foreground">(sandwich)</span>
                  )}
                </button>
              )
            })}
          </div>
        </>
      )}

      <Dialog
        open={!!selectedDate}
        onOpenChange={(open) => {
          if (!open) closeDialog()
        }}
      >
        <DialogContent className="sm:max-w-md">
          {selectedDate && (
            <>
              <DialogHeader className="pr-10">
                <DialogTitle>{formatDateLabel(selectedDate)}</DialogTitle>
                {selectedEntry && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <AttendanceCalendarStatusBadge status={selectedEntry.status} />
                    {selectedEntry.isSandwichLop && (
                      <span className="text-xs text-muted-foreground">(sandwich)</span>
                    )}
                    {selectedEntry.isManualOverride && (
                      <span className="text-xs text-muted-foreground">(manually overridden)</span>
                    )}
                  </div>
                )}
              </DialogHeader>

              <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
                {selectedEntry && (
                  <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                    <div className="rounded-md border bg-muted/30 p-2">
                      <div className="text-[11px] text-muted-foreground">Check In</div>
                      <div className="font-medium">{formatTime(selectedEntry.checkIn)}</div>
                    </div>
                    <div className="rounded-md border bg-muted/30 p-2">
                      <div className="text-[11px] text-muted-foreground">Check Out</div>
                      <div className="font-medium">{formatTime(selectedEntry.checkOut)}</div>
                    </div>
                    <div className="rounded-md border bg-muted/30 p-2">
                      <div className="text-[11px] text-muted-foreground">Worked</div>
                      <div className="font-medium">
                        {selectedEntry.workedMinutes !== undefined
                          ? `${(selectedEntry.workedMinutes / 60).toFixed(1)}h`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-md border bg-muted/30 p-2">
                      <div className="text-[11px] text-muted-foreground">Flags</div>
                      <div className="flex flex-wrap gap-1 font-medium">
                        {selectedEntry.isLate && <span className="text-amber-600">Late</span>}
                        {selectedEntry.isEarlyOut && <span className="text-amber-600">Early out</span>}
                        {!selectedEntry.isLate && !selectedEntry.isEarlyOut && "—"}
                      </div>
                    </div>
                  </div>
                )}

                {canOverride && !overrideOpen && (
                  <Button variant="outline" size="sm" onClick={() => setOverrideOpen(true)}>
                    <PencilIcon data-icon="inline-start" />
                    Override status
                  </Button>
                )}

                {canOverride && overrideOpen && (
                  <div className="flex flex-col gap-3 rounded-lg border p-3">
                    <div className="flex flex-col gap-1.5">
                      <Label>New status</Label>
                      <Select
                        value={overrideStatus}
                        onValueChange={(value) => setOverrideStatus(value as AttendanceOverrideStatus)}
                        items={OVERRIDE_STATUS_OPTIONS}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {OVERRIDE_STATUS_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label>Note (required)</Label>
                      <Textarea
                        value={overrideNote}
                        onChange={(e) => setOverrideNote(e.target.value)}
                        placeholder="Reason for this override…"
                      />
                    </div>
                    <div className="flex justify-between gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setOverrideOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        disabled={!overrideNote.trim() || overrideMutation.isPending}
                        onClick={() => overrideMutation.mutate()}
                      >
                        {overrideMutation.isPending ? "Saving…" : "Save override"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
