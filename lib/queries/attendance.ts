import { keepPreviousData, queryOptions } from "@tanstack/react-query"

import {
  getAttendanceCalendarQuery,
  getAttendanceMonthlySummaryQuery,
  getTodayAttendanceQuery,
  listAttendanceQuery,
  type NoMembershipResult,
} from "@/app/dashboard/attendance/actions"
import type { AttendanceCalendarEntry, AttendanceMonthlySummary, AttendanceStatus, TodayAttendance } from "@/lib/api"
import { NO_MEMBERSHIP_ATTENDANCE_MESSAGE } from "@/lib/attendance-errors"

// actions.ts's query Server Actions return a `{ noMembership: true }`
// sentinel instead of throwing for the expected "actor has no
// CompanyMembership in this company" case (see that file's doc comment for
// why it's a sentinel, not a thrown ApiError). Unwrapping happens here,
// rather than in actions.ts itself, so the actual `throw` — which is what
// puts the query into TanStack Query's normal error state for
// attendance-checkin-widget.tsx/attendance-summary-cards.tsx/
// attendance-calendar.tsx's existing `noMembershipAttendanceMessage(error)`
// checks to render their friendly empty state — happens inside a plain
// function, not a "use server" one, so it never triggers Next.js's
// Server-Action-exception terminal logging.
function isNoMembershipResult(value: unknown): value is NoMembershipResult {
  return !!value && typeof value === "object" && (value as { noMembership?: unknown }).noMembership === true
}

function unwrapOrThrowNoMembership<T>(value: T | NoMembershipResult): T {
  if (isNoMembershipResult(value)) {
    throw new Error(NO_MEMBERSHIP_ATTENDANCE_MESSAGE)
  }
  return value
}

export function currentYearMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

export interface AttendanceListParams {
  companyId?: string
  membershipId?: string
  from?: string
  to?: string
  status?: AttendanceStatus
  page?: number
  limit?: number
}

export interface AttendanceSummaryParams {
  companyId?: string
  membershipId?: string
  yearMonth: string
}

export interface AttendanceCalendarParams {
  companyId?: string
  membershipId?: string
  yearMonth: string
}

export const attendanceKeys = {
  all: ["attendance"] as const,
  today: (companyId?: string) => [...attendanceKeys.all, "today", companyId] as const,
  lists: () => [...attendanceKeys.all, "list"] as const,
  list: (params: AttendanceListParams) => [...attendanceKeys.lists(), params] as const,
  summaries: () => [...attendanceKeys.all, "summary"] as const,
  summary: (params: AttendanceSummaryParams) => [...attendanceKeys.summaries(), params] as const,
  calendars: () => [...attendanceKeys.all, "calendar"] as const,
  calendar: (params: AttendanceCalendarParams) => [...attendanceKeys.calendars(), params] as const,
}

export const todayAttendanceQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: attendanceKeys.today(companyId),
    queryFn: async () => unwrapOrThrowNoMembership<TodayAttendance | null>(await getTodayAttendanceQuery(companyId)),
  })

export const attendanceListQueryOptions = (params: AttendanceListParams) =>
  queryOptions({
    queryKey: attendanceKeys.list(params),
    queryFn: () => listAttendanceQuery(params),
    // Same sameScope-guarded pattern as employee-groups-table.tsx/etc (see
    // attendanceCalendarQueryOptions below) — attendance-table.tsx applies
    // this via a bare `placeholderData: keepPreviousData` at the useQuery
    // call site today, which means switching companies mid-session could
    // flash the OLD company's rows while the new company's page 1 request is
    // in flight. Scoping the guard here (companyId only — from/to/page are
    // exactly what SHOULD keep showing previous data while paging/changing
    // month) fixes it for every current and future caller, not just the one
    // call site that happened to remember to add its own guard.
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as AttendanceListParams | undefined
      const sameScope = prevParams !== undefined && prevParams.companyId === params.companyId
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })

export const attendanceMonthlySummaryQueryOptions = (params: AttendanceSummaryParams) =>
  queryOptions({
    queryKey: attendanceKeys.summary(params),
    queryFn: async () =>
      unwrapOrThrowNoMembership<AttendanceMonthlySummary>(await getAttendanceMonthlySummaryQuery(params)),
  })

export const attendanceCalendarQueryOptions = (params: AttendanceCalendarParams) =>
  queryOptions({
    queryKey: attendanceKeys.calendar(params),
    queryFn: async () =>
      unwrapOrThrowNoMembership<AttendanceCalendarEntry[]>(await getAttendanceCalendarQuery(params)),
    // Keep last month's grid on screen while the next month loads instead of
    // flashing to a loading state — but ONLY within the same company/employee
    // scope. A bare `placeholderData: keepPreviousData` (what this used to
    // be) shows the last successful result for ANY new query key while it's
    // in flight, including one from a just-switched company — exactly the
    // "old company's calendar stays rendered after switching" bug. Same
    // sameScope-guarded pattern as employee-groups-table.tsx and its many
    // siblings (see any of the *-table.tsx components with a `sameScope`
    // placeholderData callback) — yearMonth is deliberately excluded from
    // the comparison since month-to-month navigation within the same
    // company/employee is exactly the case this is meant to keep smooth.
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as AttendanceCalendarParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === params.companyId &&
        prevParams.membershipId === params.membershipId
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })
