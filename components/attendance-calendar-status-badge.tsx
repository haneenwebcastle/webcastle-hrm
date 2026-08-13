import type { AttendanceCalendarStatus } from "@/lib/api"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

// Own badge component rather than extending attendance-status-badge.tsx —
// that one is narrowly typed to the plain check-in/list AttendanceStatus
// enum (present/half_day/absent/on_leave) and every existing call site
// (attendance-table.tsx) relies on that narrowness for exhaustiveness. The
// calendar surfaces a wider set of states (lop/weekly_off/holiday/future/
// no_shift), so it gets its own mapping instead.
const STATUS_CONFIG: Record<
  AttendanceCalendarStatus,
  { label: string; variant: "default" | "secondary" | "outline" | "destructive"; className?: string }
> = {
  present: { label: "Present", variant: "default" },
  half_day: { label: "Half Day", variant: "secondary" },
  absent: { label: "Absent", variant: "destructive" },
  on_leave: { label: "On Leave", variant: "outline" },
  lop: { label: "LOP", variant: "destructive" },
  weekly_off: { label: "Weekly Off", variant: "outline", className: "text-muted-foreground" },
  holiday: { label: "Holiday", variant: "outline", className: "text-muted-foreground" },
  future: { label: "Future", variant: "outline", className: "text-muted-foreground/60 border-dashed" },
  no_shift: { label: "No Shift", variant: "outline", className: "text-muted-foreground" },
}

export function attendanceCalendarStatusConfig(status: AttendanceCalendarStatus) {
  return STATUS_CONFIG[status]
}

export function AttendanceCalendarStatusBadge({
  status,
  className,
}: {
  status: AttendanceCalendarStatus
  className?: string
}) {
  const config = STATUS_CONFIG[status]
  return (
    <Badge variant={config.variant} className={cn(config.className, className)}>
      {config.label}
    </Badge>
  )
}

/**
 * Compact "glance" indicator for the month-grid cells (attendance-calendar.tsx).
 * A full Badge per cell (the original implementation) reads as a grid of
 * large button-like bars — not how a dense HR calendar should look. Instead
 * every cell gets a small colored dot + a tiny label, and the handful of
 * states that carry no real signal (no shift/future/weekly off/holiday)
 * recede into the muted-foreground palette instead of competing visually
 * with the states that actually matter (absent/LOP/half day).
 */
const DOT_CONFIG: Record<
  AttendanceCalendarStatus,
  { label: string; dotClassName: string; textClassName: string; muted: boolean }
> = {
  present: { label: "Present", dotClassName: "bg-emerald-500", textClassName: "text-emerald-700 dark:text-emerald-400", muted: false },
  half_day: { label: "Half Day", dotClassName: "bg-amber-500", textClassName: "text-amber-700 dark:text-amber-400", muted: false },
  absent: { label: "Absent", dotClassName: "bg-red-500", textClassName: "text-red-700 dark:text-red-400", muted: false },
  on_leave: { label: "Leave", dotClassName: "bg-blue-500", textClassName: "text-blue-700 dark:text-blue-400", muted: false },
  lop: { label: "LOP", dotClassName: "bg-rose-600", textClassName: "text-rose-700 dark:text-rose-400", muted: false },
  weekly_off: { label: "Off", dotClassName: "bg-muted-foreground/40", textClassName: "text-muted-foreground", muted: true },
  holiday: { label: "Holiday", dotClassName: "bg-muted-foreground/40", textClassName: "text-muted-foreground", muted: true },
  future: { label: "", dotClassName: "bg-transparent", textClassName: "text-muted-foreground/40", muted: true },
  no_shift: { label: "", dotClassName: "bg-muted-foreground/20", textClassName: "text-muted-foreground/50", muted: true },
}

export function attendanceCalendarDotConfig(status: AttendanceCalendarStatus) {
  return DOT_CONFIG[status]
}
