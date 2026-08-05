"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createDisciplinaryActionType,
  deleteDisciplinaryActionType,
  getDisciplinaryActionTypeOptions,
  listDisciplinaryActionTypes,
  updateDisciplinaryActionType,
  type DisciplinaryActionSeverity,
  type DisciplinaryActionType,
  type PaginatedDisciplinaryActionTypes,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listDisciplinaryActionTypesQuery(params: {
  search?: string
  severity?: DisciplinaryActionSeverity
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedDisciplinaryActionTypes> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listDisciplinaryActionTypes(token, params)
}

export async function getDisciplinaryActionTypeOptionsQuery(
  companyId?: string
): Promise<{ id: string; name: string; severity: DisciplinaryActionSeverity; requiresApproval: boolean }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getDisciplinaryActionTypeOptions(token, companyId)
}

// --- Mutations ---

export type DisciplinaryActionTypeActionResult =
  | { success: true; disciplinaryActionType: DisciplinaryActionType }
  | { error: string; statusCode?: number }
export type DeleteDisciplinaryActionTypeActionResult = { success: true } | { error: string; statusCode?: number }

export async function createDisciplinaryActionTypeAction(
  data: {
    name: string
    description?: string
    severity: DisciplinaryActionSeverity
    requiresApproval?: boolean
  },
  companyId?: string
): Promise<DisciplinaryActionTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const disciplinaryActionType = await createDisciplinaryActionType(token, data, companyId)
    revalidatePath("/dashboard/disciplinary-action-types")
    return { success: true, disciplinaryActionType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create disciplinary action type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateDisciplinaryActionTypeAction(
  id: string,
  data: {
    name?: string
    description?: string | null
    severity?: DisciplinaryActionSeverity
    requiresApproval?: boolean
    isActive?: boolean
  }
): Promise<DisciplinaryActionTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const disciplinaryActionType = await updateDisciplinaryActionType(token, id, data)
    revalidatePath("/dashboard/disciplinary-action-types")
    return { success: true, disciplinaryActionType }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update disciplinary action type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteDisciplinaryActionTypeAction(
  id: string
): Promise<DeleteDisciplinaryActionTypeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteDisciplinaryActionType(token, id)
    revalidatePath("/dashboard/disciplinary-action-types")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete disciplinary action type",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
