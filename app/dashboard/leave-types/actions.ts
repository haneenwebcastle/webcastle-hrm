"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createLeaveType,
  deleteLeaveType,
  getLeaveTypeOptions,
  listLeaveTypes,
  updateLeaveType,
  type LeaveType,
  type LeaveTypeFormData,
  type PaginatedLeaveTypes,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"
import type { LeaveTypesListParams } from "@/lib/queries/leave-types"

// --- Queries ---

export async function listLeaveTypesQuery(params: LeaveTypesListParams): Promise<PaginatedLeaveTypes> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listLeaveTypes(token, params)
}

export async function getLeaveTypeOptionsQuery(
  companyId?: string
): Promise<{ id: string; name: string; code?: string }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getLeaveTypeOptions(token, companyId)
}

// --- Mutations ---

export type LeaveTypeActionResult = { success: true; leaveType: LeaveType } | { error: string; statusCode?: number }

export async function createLeaveTypeAction(
  data: LeaveTypeFormData,
  companyId?: string
): Promise<LeaveTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const leaveType = await createLeaveType(token, data, companyId)
    revalidatePath("/dashboard/leave-types")
    return { success: true, leaveType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create leave type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateLeaveTypeAction(
  id: string,
  data: Partial<LeaveTypeFormData> & { isActive?: boolean }
): Promise<LeaveTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const leaveType = await updateLeaveType(token, id, data)
    revalidatePath("/dashboard/leave-types")
    return { success: true, leaveType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update leave type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteLeaveTypeAction(id: string): Promise<{ success: true } | { error: string; statusCode?: number }> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    await deleteLeaveType(token, id)
    revalidatePath("/dashboard/leave-types")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete leave type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
