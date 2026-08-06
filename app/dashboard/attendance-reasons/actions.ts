"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createAttendanceReason,
  deleteAttendanceReason,
  getAttendanceReasonOptions,
  listAttendanceReasons,
  updateAttendanceReason,
  type AttendanceReason,
  type AttendanceReasonTrigger,
  type PaginatedAttendanceReasons,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listAttendanceReasonsQuery(params: {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedAttendanceReasons> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listAttendanceReasons(token, params)
}

export async function getAttendanceReasonOptionsQuery(
  companyId?: string,
  trigger?: AttendanceReasonTrigger
): Promise<{ id: string; name: string }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getAttendanceReasonOptions(token, companyId, trigger)
}

// --- Mutations ---

export type AttendanceReasonActionResult =
  | { success: true; attendanceReason: AttendanceReason }
  | { error: string; statusCode?: number }
export type DeleteAttendanceReasonActionResult = { success: true } | { error: string; statusCode?: number }

export async function createAttendanceReasonAction(
  data: { name: string; description?: string; appliesTo?: AttendanceReasonTrigger[] },
  companyId?: string
): Promise<AttendanceReasonActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const attendanceReason = await createAttendanceReason(token, data, companyId)
    revalidatePath("/dashboard/attendance-reasons")
    return { success: true, attendanceReason }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create reason",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateAttendanceReasonAction(
  id: string,
  data: { name?: string; description?: string | null; appliesTo?: AttendanceReasonTrigger[]; isActive?: boolean }
): Promise<AttendanceReasonActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const attendanceReason = await updateAttendanceReason(token, id, data)
    revalidatePath("/dashboard/attendance-reasons")
    return { success: true, attendanceReason }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update reason",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteAttendanceReasonAction(id: string): Promise<DeleteAttendanceReasonActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteAttendanceReason(token, id)
    revalidatePath("/dashboard/attendance-reasons")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete reason",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
