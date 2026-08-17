"use client"

import type { DerivedScheduleDay } from "@/lib/api"
import { cn } from "@/lib/utils"

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

/**
 * Phase 4 (task #166/#168) — a month grid rendering of GET
 * /employees/:id/schedule's derived days. Purely presentational: the parent
 * (employee-shift-sheet.tsx) fetches `days` for whatever [from, to] range is
 * currently viewed and hands them in — this component just lays out one
 * calendar month and doesn't know or care whether a day came from a plain
 * assignment, rotation math, or an exception (it just reads `day.source` to
 * decide how to badge the cell).
 */
export function ShiftScheduleCalendar({
  year,
  month, // 0-11
  days,
}: {
  year: number
  month: number
  days: DerivedScheduleDay[]
}) {
  const dayByDate = new Map(days.map((d) => [d.date, d]))
  const firstOfMonth = new Date(Date.UTC(year, month, 1))
  const startWeekday = firstOfMonth.getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

  const cells: (DerivedScheduleDay | null)[] = Array.from({ length: startWeekday }, () => null)
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = new Date(Date.UTC(year, month, d)).toISOString().slice(0, 10)
    cells.push(dayByDate.get(dateStr) ?? null)
  }

  return (
    <div className="grid grid-cols-7 gap-1">
      {WEEKDAY_LABELS.map((label) => (
        <div key={label} className="pb-1 text-center text-xs font-medium text-muted-foreground">
          {label}
        </div>
      ))}
      {cells.map((day, i) => {
        if (!day) return <div key={i} />
        const dayNumber = Number(day.date.slice(8, 10))
        return (
          <div
            key={day.date}
            className={cn(
              "flex min-h-16 flex-col gap-0.5 rounded-md border p-1.5 text-xs",
              // Applies whenever the day is a weekly off, whether or not a
              // shift name is also shown — previously this only triggered
              // when there was no shift at all, so a rotation/assignment day
              // that happened to fall on a weekly-off day had no visual
              // distinction whatsoever (and the old inline " (off)" text
              // suffix was getting truncated away by `truncate` below before
              // it was ever visible — same root cause, two symptoms).
              //
              // /60 read fine here because this grid renders inside a Sheet
              // (ambient bg ~= --popover/--card, oklch 0.205 in dark mode),
              // so blending the lighter --muted (0.269) at 60% only nudged
              // the lightness up slightly. The plain Attendance page's
              // calendar (attendance-calendar.tsx) sits directly on the
              // page's --background (0.145) instead, where the identical
              // class produced a much bigger, more visible jump — matching
              // opacity here too so both calendars read the same regardless
              // of what they're mounted on.
              day.isWeeklyOff && "bg-muted/15",
              day.isException && "border-amber-400 dark:border-amber-600",
              // Holiday takes precedence visually (same as attendance-calendar's
              // "holiday wins the tie with weekly_off" rule) — a distinct
              // emerald border/tint so it's never confused with the amber
              // "Off"/exception styling above.
              day.isHoliday && "border-emerald-400 bg-emerald-500/10 dark:border-emerald-600 dark:bg-emerald-500/15"
            )}
            title={day.isHoliday ? `${day.holidayName} (holiday)` : day.source}
          >
            <span className="font-medium">{dayNumber}</span>
            {day.isHoliday && (
              <span className="truncate text-emerald-600 dark:text-emerald-400">{day.holidayName}</span>
            )}
            {day.shiftName ? (
              <>
                <span className="truncate text-muted-foreground">{day.shiftName}</span>
                {day.isWeeklyOff && (
                  <span className="text-[10px] font-medium text-amber-600 dark:text-amber-500">Off</span>
                )}
              </>
            ) : day.isWeeklyOff || day.isException ? (
              <span className="text-muted-foreground">Off</span>
            ) : !day.isHoliday ? (
              <span className="text-muted-foreground">—</span>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
