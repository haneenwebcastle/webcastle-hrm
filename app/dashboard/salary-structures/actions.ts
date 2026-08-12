"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createSalaryStructure,
  deleteSalaryStructure,
  getSalaryStructureOptions,
  listSalaryStructures,
  updateSalaryStructure,
  type PaginatedSalaryStructures,
  type SalaryStructure,
  type SalaryStructureComponentInput,
  type SalaryStructureOption,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---
// Same "Server Action for queries, throws on failure" convention as every
// other feature's actions.ts — useQuery expects a throw, the mutation
// actions below return `{ error }` instead because that's what the mutation
// UI components already destructure directly.

export async function listSalaryStructuresQuery(params: {
  search?: string
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedSalaryStructures> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listSalaryStructures(token, params)
}

export async function getSalaryStructureOptionsQuery(companyId?: string): Promise<SalaryStructureOption[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getSalaryStructureOptions(token, companyId)
}

// --- Mutations ---

export type SalaryStructureActionResult =
  | { success: true; salaryStructure: SalaryStructure }
  | { error: string; statusCode?: number }
export type DeleteSalaryStructureActionResult = { success: true } | { error: string; statusCode?: number }

export async function createSalaryStructureAction(
  data: {
    name: string
    description?: string
    components: SalaryStructureComponentInput[]
  },
  companyId?: string
): Promise<SalaryStructureActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  if (!companyId) return { error: "No company selected" }

  try {
    const salaryStructure = await createSalaryStructure(token, { ...data, companyId })
    revalidatePath("/dashboard/salary-structures")
    return { success: true, salaryStructure }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create salary structure",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateSalaryStructureAction(
  id: string,
  data: {
    name?: string
    description?: string
    components?: SalaryStructureComponentInput[]
  },
  companyId?: string
): Promise<SalaryStructureActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const salaryStructure = await updateSalaryStructure(token, id, data, companyId)
    revalidatePath("/dashboard/salary-structures")
    return { success: true, salaryStructure }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update salary structure",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteSalaryStructureAction(
  id: string,
  companyId?: string
): Promise<DeleteSalaryStructureActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteSalaryStructure(token, id, companyId)
    revalidatePath("/dashboard/salary-structures")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete salary structure",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
