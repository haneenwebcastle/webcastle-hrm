"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createWorkType,
  deleteWorkType,
  getWorkTypeOptions,
  listWorkTypes,
  updateWorkType,
  type PaginatedWorkTypes,
  type WorkType,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listWorkTypesQuery(params: {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedWorkTypes> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listWorkTypes(token, params)
}

export async function getWorkTypeOptionsQuery(
  companyId?: string
): Promise<{ id: string; name: string; isDefault: boolean }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getWorkTypeOptions(token, companyId)
}

// --- Mutations ---

export type WorkTypeActionResult = { success: true; workType: WorkType } | { error: string; statusCode?: number }
export type DeleteWorkTypeActionResult = { success: true } | { error: string; statusCode?: number }

export async function createWorkTypeAction(
  data: { name: string; description?: string; isDefault?: boolean },
  companyId?: string
): Promise<WorkTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const workType = await createWorkType(token, data, companyId)
    revalidatePath("/dashboard/work-types")
    return { success: true, workType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create work type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateWorkTypeAction(
  id: string,
  data: { name?: string; description?: string | null; isDefault?: boolean; isActive?: boolean }
): Promise<WorkTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const workType = await updateWorkType(token, id, data)
    revalidatePath("/dashboard/work-types")
    return { success: true, workType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update work type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteWorkTypeAction(id: string): Promise<DeleteWorkTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteWorkType(token, id)
    revalidatePath("/dashboard/work-types")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete work type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
