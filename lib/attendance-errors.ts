// Shared "this actor has no CompanyMembership in the active company" empty-state
// classifier for the self-service Attendance page's widgets (check-in widget,
// summary cards, calendar). Always a Super Admin viewing/acting on a company
// they don't personally belong to (see attendance.service.ts's
// requireOwnMembership and getAttendanceCalendar) — a real, expected state for
// that role, not a malformed request or a bug, so every widget below should
// render a friendly explanation instead of a crashed/destructive error state
// for exactly these two backend messages, while still surfacing any OTHER
// error (network failure, unexpected 5xx, validation error, etc.) as a real
// error rather than silently swallowing it.
//
// Errors thrown by a Server Action ("use server" functions in
// app/dashboard/attendance/actions.ts) cross the RSC boundary as a plain
// `Error` with just the `message` preserved — not the original `ApiError`
// instance/statusCode — so matching on `error.message` (not `error instanceof
// ApiError`) is the only thing that works client-side here. Same convention
// attendance-calendar.tsx already used before this file existed; centralized
// here so attendance-summary-cards.tsx and attendance-checkin-widget.tsx can
// share the exact same check instead of drifting.
const NO_MEMBERSHIP_MESSAGES = new Set<string>([
  // getAttendanceCalendar / getAttendanceMonthlySummary's self-view branch
  // (attendance.service.ts) when the actor has no membership at all in the
  // active company.
  "You don't have an employee record in this company, so there's no personal attendance to show.",
  // requireOwnMembership (attendance.service.ts) — used by getTodayAttendance,
  // checkIn, and checkOut alike, hence the generic "check in against" wording
  // even when it surfaces from a read (getTodayAttendance), not an actual
  // check-in attempt.
  "No active company membership to check in against",
])

export const NO_MEMBERSHIP_ATTENDANCE_HINT =
  "You don't have an employee record in this company, so there's no personal attendance to show here. Switch to a company you belong to, or ask an admin to add you as an employee."

/**
 * One of the two backend messages above, re-exported so
 * lib/queries/attendance.ts can re-throw with this exact `.message` after
 * unwrapping a `{ noMembership: true }` sentinel from
 * app/dashboard/attendance/actions.ts — see that file's doc comment for why
 * the Server Actions themselves catch-and-return-a-sentinel instead of
 * throwing (avoids Next.js logging a "use server" exception to the terminal
 * for this entirely expected state), while this thrown-on-the-client-side
 * Error is what lets `noMembershipAttendanceMessage` below keep working
 * unchanged for every widget that already matches on it.
 */
export const NO_MEMBERSHIP_ATTENDANCE_MESSAGE =
  "No active company membership to check in against"

/** Message-only check (no `Error` wrapper) — used by actions.ts to classify a caught `ApiError` before it ever crosses the Server Action boundary. */
export function isNoMembershipAttendanceApiMessage(message: string | undefined): boolean {
  return !!message && NO_MEMBERSHIP_MESSAGES.has(message)
}

/**
 * Returns the friendly hint to render when `error` is one of the known
 * "no CompanyMembership here" backend messages, or `null` for any other
 * error (which the caller should keep surfacing as a real error).
 */
export function noMembershipAttendanceMessage(error: unknown): string | null {
  if (error instanceof Error && isNoMembershipAttendanceApiMessage(error.message)) {
    return NO_MEMBERSHIP_ATTENDANCE_HINT
  }
  return null
}
