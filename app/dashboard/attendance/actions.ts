"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  checkIn,
  checkOut,
  decideRegularizationRequest,
  getAttendanceCalendar,
  getAttendanceMonthlySummary,
  getTodayAttendance,
  listAttendance,
  listRegularizationRequests,
  overrideAttendanceStatus,
  submitRegularizationRequest,
  type Attendance,
  type AttendanceCalendarEntry,
  type AttendanceMonthlySummary,
  type AttendanceOverrideStatus,
  type AttendanceRegularization,
  type AttendanceRegularizationStatus,
  type AttendanceStatus,
  type PaginatedAttendance,
  type PaginatedAttendanceRegularizations,
  type TodayAttendance,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"
import { isNoMembershipAttendanceApiMessage } from "@/lib/attendance-errors"

// --- Attendance queries ---

// Returned instead of throwing when the backend's "no CompanyMembership in
// this company" case fires (a Super Admin viewing/acting on a company they
// don't personally belong to — attendance.service.ts's requireOwnMembership
// / getAttendanceCalendar's self-view branch). This is an entirely expected,
// non-error state, but a "use server" function that *throws* gets its
// exception logged by Next.js to the terminal regardless of whether the
// caller later catches the resulting rejection — so surfacing it as an error
// at all (even one destined to be caught gracefully by a widget) means every
// Super-Admin company-switch onto a company they don't belong to spams the
// server log. Catching here and returning this sentinel instead means the
// Server Action itself never throws; lib/queries/attendance.ts's queryFn
// wrappers unwrap the sentinel and re-throw a plain `Error` on the
// client/query side instead — a throw inside an ordinary (non-"use server")
// function, which TanStack Query already handles via its normal error state
// without Next.js's Server-Action-specific console logging kicking in.
export interface NoMembershipResult {
  noMembership: true
}

function isNoMembershipApiError(error: unknown): boolean {
  return error instanceof ApiError && isNoMembershipAttendanceApiMessage(error.message)
}

export async function getTodayAttendanceQuery(
  companyId?: string
): Promise<TodayAttendance | null | NoMembershipResult> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  try {
    return await getTodayAttendance(token, companyId)
  } catch (error) {
    if (isNoMembershipApiError(error)) return { noMembership: true }
    throw error
  }
}

export async function listAttendanceQuery(params: {
  companyId?: string
  membershipId?: string
  from?: string
  to?: string
  status?: AttendanceStatus
  page?: number
  limit?: number
}): Promise<PaginatedAttendance> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listAttendance(token, params)
}

export async function getAttendanceMonthlySummaryQuery(params: {
  companyId?: string
  membershipId?: string
  yearMonth: string
}): Promise<AttendanceMonthlySummary | NoMembershipResult> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  try {
    return await getAttendanceMonthlySummary(token, params)
  } catch (error) {
    if (isNoMembershipApiError(error)) return { noMembership: true }
    throw error
  }
}

export async function getAttendanceCalendarQuery(params: {
  companyId?: string
  membershipId?: string
  yearMonth: string
}): Promise<AttendanceCalendarEntry[] | NoMembershipResult> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  try {
    return await getAttendanceCalendar(token, params)
  } catch (error) {
    if (isNoMembershipApiError(error)) return { noMembership: true }
    throw error
  }
}

// --- Attendance mutations ---

export type AttendanceActionResult = { success: true; attendance: Attendance } | { error: string; statusCode?: number }

export async function checkInAction(
  data: { reasonId?: string } = {},
  companyId?: string
): Promise<AttendanceActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const attendance = await checkIn(token, data, companyId)
    revalidatePath("/dashboard/attendance")
    return { success: true, attendance }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to check in",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function checkOutAction(
  data: { reasonId?: string } = {},
  companyId?: string
): Promise<AttendanceActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const attendance = await checkOut(token, data, companyId)
    revalidatePath("/dashboard/attendance")
    return { success: true, attendance }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to check out",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export type AttendanceOverrideActionResult =
  | { success: true; attendance: Attendance }
  | { error: string; statusCode?: number }

export async function overrideAttendanceStatusAction(
  membershipId: string,
  date: string,
  data: { companyId?: string; status: AttendanceOverrideStatus; note: string }
): Promise<AttendanceOverrideActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const attendance = await overrideAttendanceStatus(token, membershipId, date, data)
    revalidatePath("/dashboard/attendance")
    revalidatePath("/dashboard/employee-attendance")
    return { success: true, attendance }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to override attendance status",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

// --- Regularization queries ---

export async function listRegularizationRequestsQuery(params: {
  companyId?: string
  membershipId?: string
  status?: AttendanceRegularizationStatus
  page?: number
  limit?: number
}): Promise<PaginatedAttendanceRegularizations> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listRegularizationRequests(token, params)
}

// --- Regularization mutations ---

export type RegularizationActionResult =
  | { success: true; regularization: AttendanceRegularization }
  | { error: string; statusCode?: number }

export async function submitRegularizationRequestAction(
  data: {
    date: string
    requestedStatus: AttendanceStatus
    requestedCheckInAt?: string
    requestedCheckOutAt?: string
    reasonId?: string
    note: string
    approverEmployeeId?: string
  },
  companyId?: string
): Promise<RegularizationActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const regularization = await submitRegularizationRequest(token, data, companyId)
    revalidatePath("/dashboard/attendance")
    return { success: true, regularization }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to submit regularization request",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function decideRegularizationRequestAction(
  id: string,
  data: { decision: "approved" | "rejected"; note?: string }
): Promise<RegularizationActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const regularization = await decideRegularizationRequest(token, id, data)
    revalidatePath("/dashboard/attendance")
    revalidatePath("/dashboard/approvals")
    return { success: true, regularization }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to decide regularization request",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
