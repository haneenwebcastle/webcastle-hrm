"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createRotatingShift,
  deleteRotatingShift,
  getRotatingShiftOptions,
  listRotatingShifts,
  updateRotatingShift,
  type PaginatedRotatingShifts,
  type RotatingShift,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listRotatingShiftsQuery(params: {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedRotatingShifts> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listRotatingShifts(token, params)
}

export async function getRotatingShiftOptionsQuery(companyId?: string): Promise<{ id: string; name: string }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getRotatingShiftOptions(token, companyId)
}

// --- Mutations ---

export type RotatingShiftActionResult =
  | { success: true; rotatingShift: RotatingShift }
  | { error: string; statusCode?: number }
export type DeleteRotatingShiftActionResult = { success: true } | { error: string; statusCode?: number }

export async function createRotatingShiftAction(
  data: { name: string; description?: string; shiftIds: string[]; intervalDays: number },
  companyId?: string
): Promise<RotatingShiftActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const rotatingShift = await createRotatingShift(token, data, companyId)
    revalidatePath("/dashboard/rotating-shifts")
    return { success: true, rotatingShift }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create rotating shift",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateRotatingShiftAction(
  id: string,
  data: {
    name?: string
    description?: string | null
    shiftIds?: string[]
    intervalDays?: number
    isActive?: boolean
  }
): Promise<RotatingShiftActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const rotatingShift = await updateRotatingShift(token, id, data)
    revalidatePath("/dashboard/rotating-shifts")
    return { success: true, rotatingShift }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update rotating shift",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteRotatingShiftAction(id: string): Promise<DeleteRotatingShiftActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteRotatingShift(token, id)
    revalidatePath("/dashboard/rotating-shifts")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete rotating shift",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
