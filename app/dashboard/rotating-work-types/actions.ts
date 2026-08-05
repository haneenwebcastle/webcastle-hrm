"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createRotatingWorkType,
  deleteRotatingWorkType,
  getRotatingWorkTypeOptions,
  listRotatingWorkTypes,
  updateRotatingWorkType,
  type PaginatedRotatingWorkTypes,
  type RotatingWorkType,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listRotatingWorkTypesQuery(params: {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedRotatingWorkTypes> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listRotatingWorkTypes(token, params)
}

export async function getRotatingWorkTypeOptionsQuery(
  companyId?: string
): Promise<{ id: string; name: string }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getRotatingWorkTypeOptions(token, companyId)
}

// --- Mutations ---

export type RotatingWorkTypeActionResult =
  | { success: true; rotatingWorkType: RotatingWorkType }
  | { error: string; statusCode?: number }
export type DeleteRotatingWorkTypeActionResult = { success: true } | { error: string; statusCode?: number }

export async function createRotatingWorkTypeAction(
  data: { name: string; description?: string; workTypeIds: string[]; intervalDays: number },
  companyId?: string
): Promise<RotatingWorkTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const rotatingWorkType = await createRotatingWorkType(token, data, companyId)
    revalidatePath("/dashboard/rotating-work-types")
    return { success: true, rotatingWorkType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create rotating work type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateRotatingWorkTypeAction(
  id: string,
  data: {
    name?: string
    description?: string | null
    workTypeIds?: string[]
    intervalDays?: number
    isActive?: boolean
  }
): Promise<RotatingWorkTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const rotatingWorkType = await updateRotatingWorkType(token, id, data)
    revalidatePath("/dashboard/rotating-work-types")
    return { success: true, rotatingWorkType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update rotating work type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteRotatingWorkTypeAction(id: string): Promise<DeleteRotatingWorkTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteRotatingWorkType(token, id)
    revalidatePath("/dashboard/rotating-work-types")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete rotating work type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
