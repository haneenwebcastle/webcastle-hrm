"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createEmployeeGroup,
  deleteEmployeeGroup,
  getEmployeeGroupOptions,
  listEmployeeGroups,
  updateEmployeeGroup,
  type EmployeeGroup,
  type PaginatedEmployeeGroups,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listEmployeeGroupsQuery(params: {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedEmployeeGroups> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEmployeeGroups(token, params)
}

export async function getEmployeeGroupOptionsQuery(
  companyId?: string
): Promise<{ id: string; name: string }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getEmployeeGroupOptions(token, companyId)
}

// --- Mutations ---

export type EmployeeGroupActionResult =
  | { success: true; group: EmployeeGroup }
  | { error: string; statusCode?: number }
export type DeleteEmployeeGroupActionResult = { success: true } | { error: string; statusCode?: number }

export async function createEmployeeGroupAction(
  data: { name: string; description?: string; memberEmployeeIds: string[] },
  companyId?: string
): Promise<EmployeeGroupActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const group = await createEmployeeGroup(token, data, companyId)
    revalidatePath("/dashboard/employee-groups")
    return { success: true, group }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create employee group",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateEmployeeGroupAction(
  id: string,
  data: { name?: string; description?: string | null; memberEmployeeIds?: string[]; isActive?: boolean }
): Promise<EmployeeGroupActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const group = await updateEmployeeGroup(token, id, data)
    revalidatePath("/dashboard/employee-groups")
    return { success: true, group }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update employee group",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteEmployeeGroupAction(id: string): Promise<DeleteEmployeeGroupActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteEmployeeGroup(token, id)
    revalidatePath("/dashboard/employee-groups")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete employee group",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
