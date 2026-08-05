"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createEmployeeType,
  deleteEmployeeType,
  getEmployeeTypeOptions,
  listEmployeeTypes,
  updateEmployeeType,
  type EmployeeType,
  type PaginatedEmployeeTypes,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listEmployeeTypesQuery(params: {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedEmployeeTypes> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEmployeeTypes(token, params)
}

export async function getEmployeeTypeOptionsQuery(
  companyId?: string
): Promise<{ id: string; name: string; isDefault: boolean }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getEmployeeTypeOptions(token, companyId)
}

// --- Mutations ---

export type EmployeeTypeActionResult =
  | { success: true; employeeType: EmployeeType }
  | { error: string; statusCode?: number }
export type DeleteEmployeeTypeActionResult = { success: true } | { error: string; statusCode?: number }

export async function createEmployeeTypeAction(
  data: {
    name: string
    description?: string
    probationDurationDays?: number
    noticePeriodDays?: number
    isDefault?: boolean
  },
  companyId?: string
): Promise<EmployeeTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const employeeType = await createEmployeeType(token, data, companyId)
    revalidatePath("/dashboard/employee-types")
    return { success: true, employeeType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create employee type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateEmployeeTypeAction(
  id: string,
  data: {
    name?: string
    description?: string | null
    probationDurationDays?: number | null
    noticePeriodDays?: number | null
    isDefault?: boolean
    isActive?: boolean
  }
): Promise<EmployeeTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const employeeType = await updateEmployeeType(token, id, data)
    revalidatePath("/dashboard/employee-types")
    return { success: true, employeeType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update employee type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteEmployeeTypeAction(id: string): Promise<DeleteEmployeeTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteEmployeeType(token, id)
    revalidatePath("/dashboard/employee-types")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete employee type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
