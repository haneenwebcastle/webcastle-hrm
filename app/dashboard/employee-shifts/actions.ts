"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createEmployeeShift,
  deleteEmployeeShift,
  getEmployeeShiftOptions,
  listEmployeeShifts,
  updateEmployeeShift,
  type EmployeeShift,
  type PaginatedEmployeeShifts,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listEmployeeShiftsQuery(params: {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedEmployeeShifts> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEmployeeShifts(token, params)
}

export async function getEmployeeShiftOptionsQuery(
  companyId?: string
): Promise<{ id: string; name: string; startTime: string; endTime: string; isDefault: boolean }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getEmployeeShiftOptions(token, companyId)
}

// --- Mutations ---

export type EmployeeShiftActionResult = { success: true; employeeShift: EmployeeShift } | { error: string; statusCode?: number }
export type DeleteEmployeeShiftActionResult = { success: true } | { error: string; statusCode?: number }

export async function createEmployeeShiftAction(
  data: {
    name: string
    description?: string
    startTime: string
    endTime: string
    breakMinutes?: number
    weeklyOffDays?: number[]
    graceInMinutes?: number
    graceOutMinutes?: number
    isDefault?: boolean
  },
  companyId?: string
): Promise<EmployeeShiftActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const employeeShift = await createEmployeeShift(token, data, companyId)
    revalidatePath("/dashboard/employee-shifts")
    return { success: true, employeeShift }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create shift",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateEmployeeShiftAction(
  id: string,
  data: {
    name?: string
    description?: string | null
    startTime?: string
    endTime?: string
    breakMinutes?: number
    weeklyOffDays?: number[]
    graceInMinutes?: number
    graceOutMinutes?: number
    isDefault?: boolean
    isActive?: boolean
  }
): Promise<EmployeeShiftActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const employeeShift = await updateEmployeeShift(token, id, data)
    revalidatePath("/dashboard/employee-shifts")
    return { success: true, employeeShift }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update shift",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteEmployeeShiftAction(id: string): Promise<DeleteEmployeeShiftActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteEmployeeShift(token, id)
    revalidatePath("/dashboard/employee-shifts")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete shift",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
