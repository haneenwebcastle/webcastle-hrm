"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createEmployeeTag,
  deleteEmployeeTag,
  getEmployeeTagOptions,
  listEmployeeTags,
  updateEmployeeTag,
  type EmployeeTag,
  type PaginatedEmployeeTags,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listEmployeeTagsQuery(params: {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedEmployeeTags> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEmployeeTags(token, params)
}

export async function getEmployeeTagOptionsQuery(
  companyId?: string
): Promise<{ id: string; name: string; color: string }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getEmployeeTagOptions(token, companyId)
}

// --- Mutations ---

export type EmployeeTagActionResult = { success: true; employeeTag: EmployeeTag } | { error: string; statusCode?: number }
export type DeleteEmployeeTagActionResult = { success: true } | { error: string; statusCode?: number }

export async function createEmployeeTagAction(
  data: { name: string; color: string },
  companyId?: string
): Promise<EmployeeTagActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const employeeTag = await createEmployeeTag(token, data, companyId)
    revalidatePath("/dashboard/employee-tags")
    return { success: true, employeeTag }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create tag",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateEmployeeTagAction(
  id: string,
  data: { name?: string; color?: string; isActive?: boolean }
): Promise<EmployeeTagActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const employeeTag = await updateEmployeeTag(token, id, data)
    revalidatePath("/dashboard/employee-tags")
    return { success: true, employeeTag }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update tag",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteEmployeeTagAction(id: string): Promise<DeleteEmployeeTagActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteEmployeeTag(token, id)
    revalidatePath("/dashboard/employee-tags")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete tag",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
