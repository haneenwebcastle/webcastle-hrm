"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  checkIn,
  checkOut,
  decideRegularizationRequest,
  getAttendanceMonthlySummary,
  getTodayAttendance,
  listAttendance,
  listRegularizationRequests,
  submitRegularizationRequest,
  type Attendance,
  type AttendanceMonthlySummary,
  type AttendanceRegularization,
  type AttendanceRegularizationStatus,
  type AttendanceStatus,
  type PaginatedAttendance,
  type PaginatedAttendanceRegularizations,
  type TodayAttendance,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Attendance queries ---

export async function getTodayAttendanceQuery(companyId?: string): Promise<TodayAttendance | null> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getTodayAttendance(token, companyId)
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
}): Promise<AttendanceMonthlySummary> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getAttendanceMonthlySummary(token, params)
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
