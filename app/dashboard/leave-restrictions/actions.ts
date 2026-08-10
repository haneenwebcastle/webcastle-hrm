"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createBlackoutPeriod,
  deleteBlackoutPeriod,
  listBlackoutPeriods,
  updateBlackoutPeriod,
  type BlackoutPeriod,
  type BlackoutPeriodFormData,
  type PaginatedBlackoutPeriods,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"
import type { BlackoutPeriodsListParams } from "@/lib/queries/blackout-periods"

// --- Queries ---

export async function listBlackoutPeriodsQuery(
  params: BlackoutPeriodsListParams
): Promise<PaginatedBlackoutPeriods> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listBlackoutPeriods(token, params)
}

// --- Mutations ---

export type BlackoutPeriodActionResult =
  | { success: true; blackoutPeriod: BlackoutPeriod }
  | { error: string; statusCode?: number }

export async function createBlackoutPeriodAction(
  data: BlackoutPeriodFormData,
  companyId?: string
): Promise<BlackoutPeriodActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const blackoutPeriod = await createBlackoutPeriod(token, data, companyId)
    revalidatePath("/dashboard/leave-restrictions")
    return { success: true, blackoutPeriod }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create blackout period",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateBlackoutPeriodAction(
  id: string,
  data: Partial<BlackoutPeriodFormData> & { isActive?: boolean }
): Promise<BlackoutPeriodActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const blackoutPeriod = await updateBlackoutPeriod(token, id, data)
    revalidatePath("/dashboard/leave-restrictions")
    return { success: true, blackoutPeriod }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update blackout period",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteBlackoutPeriodAction(
  id: string
): Promise<{ success: true } | { error: string; statusCode?: number }> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    await deleteBlackoutPeriod(token, id)
    revalidatePath("/dashboard/leave-restrictions")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete blackout period",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
